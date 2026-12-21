import { existsSync, readFileSync } from 'node:fs';
import { dirname, posix, relative, resolve } from 'node:path';
import ts from 'typescript';

export interface DiscoveredRoute {
  path: string;
  modulePath: string;
}

export interface TraverseOptions {
  rootDir?: string;
  visitedFiles?: Set<string>;
  exportName?: string;
}

interface ArrayTraversalContext {
  arrayLiteral: ts.ArrayLiteralExpression;
  currentFile: string;
  pathPrefix: string;
  staticImports: Map<string, string>;
  rootDir: string;
  visitedFiles: Set<string>;
  result: DiscoveredRoute[];
}

interface DynamicImportInfo {
  specifier: string;
  exportName?: string;
}

/**
 * Walks Angular route definitions starting at `entryFile` using the TypeScript
 * AST so route scanning never executes application code or aborts on redirects
 * and inline components.
 */
export async function traverseRoutes(
  entryFile: string,
  pathPrefix = '',
  result: DiscoveredRoute[] = [],
  options: TraverseOptions = {}
): Promise<DiscoveredRoute[]> {
  const rootDir = options.rootDir ?? process.cwd();
  const visitedFiles = options.visitedFiles ?? new Set<string>();
  const absoluteFile = resolve(entryFile);

  if (!existsSync(absoluteFile) || visitedFiles.has(absoluteFile)) {
    return result;
  }
  visitedFiles.add(absoluteFile);

  const sourceFile = parseRouteFile(absoluteFile);
  const staticImports = collectStaticImports(sourceFile);
  const routeArrays = findRouteArrayLiterals(sourceFile, options.exportName);

  for (const arrayLiteral of routeArrays) {
    await collectRoutesFromArray({
      arrayLiteral,
      currentFile: absoluteFile,
      pathPrefix,
      staticImports,
      rootDir,
      visitedFiles,
      result
    });
  }

  return result;
}

function parseRouteFile(filePath: string): ts.SourceFile {
  const content = readFileSync(filePath, 'utf8');
  return ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true);
}

function collectStaticImports(sourceFile: ts.SourceFile): Map<string, string> {
  const imports = new Map<string, string>();
  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement) || !statement.importClause) {
      continue;
    }
    const specifier = readStringLiteral(statement.moduleSpecifier);
    if (!specifier) {
      continue;
    }
    const { name, namedBindings } = statement.importClause;
    if (name) {
      imports.set(name.text, specifier);
    }
    if (namedBindings && ts.isNamedImports(namedBindings)) {
      for (const element of namedBindings.elements) {
        imports.set(element.name.text, specifier);
      }
    }
  }
  return imports;
}

function findRouteArrayLiterals(
  sourceFile: ts.SourceFile,
  preferredExport?: string
): ts.ArrayLiteralExpression[] {
  const namedArrays = new Map<string, ts.ArrayLiteralExpression>();
  const exportedArrays: ts.ArrayLiteralExpression[] = [];
  let defaultArray: ts.ArrayLiteralExpression | undefined;

  for (const statement of sourceFile.statements) {
    if (ts.isVariableStatement(statement)) {
      const isExported = hasExportModifier(statement);
      for (const decl of statement.declarationList.declarations) {
        if (!ts.isIdentifier(decl.name) || !decl.initializer) {
          continue;
        }
        const arrayNode = unwrapArrayLiteral(decl.initializer);
        if (!arrayNode) {
          continue;
        }
        namedArrays.set(decl.name.text, arrayNode);
        if (isExported) {
          exportedArrays.push(arrayNode);
        }
      }
      continue;
    }

    if (ts.isExportAssignment(statement)) {
      defaultArray =
        unwrapArrayLiteral(statement.expression) ??
        (ts.isIdentifier(statement.expression)
          ? namedArrays.get(statement.expression.text)
          : undefined);
    }
  }

  if (preferredExport && namedArrays.has(preferredExport)) {
    return [namedArrays.get(preferredExport)!];
  }
  if (exportedArrays.length > 0) {
    return exportedArrays;
  }
  return defaultArray ? [defaultArray] : [];
}

async function collectRoutesFromArray(
  context: ArrayTraversalContext
): Promise<void> {
  const {
    arrayLiteral,
    currentFile,
    pathPrefix,
    staticImports,
    rootDir,
    visitedFiles,
    result
  } = context;
  const currentDir = dirname(currentFile);

  for (const element of arrayLiteral.elements) {
    if (!ts.isObjectLiteralExpression(element)) {
      continue;
    }

    const routePath = readObjectStringProperty(element, 'path');
    if (routePath === undefined || isSkippedPath(routePath)) {
      continue;
    }

    const fullPath = joinRoutePath(pathPrefix, routePath);
    const loadChildrenProp = findObjectProperty(element, 'loadChildren');
    const loadComponentProp = findObjectProperty(element, 'loadComponent');
    const componentProp = findObjectProperty(element, 'component');
    const childrenProp = findObjectProperty(element, 'children');

    const childImport = loadChildrenProp
      ? extractDynamicImport(loadChildrenProp.initializer)
      : undefined;
    const componentImport = loadComponentProp
      ? extractDynamicImport(loadComponentProp.initializer)?.specifier
      : resolveStaticComponentImport(componentProp, staticImports);

    const resolvedImport = componentImport ?? childImport?.specifier;
    if (resolvedImport && fullPath !== '/') {
      const modulePath = resolveModuleFolder(
        currentDir,
        resolvedImport,
        rootDir
      );
      upsertRoute(result, { path: fullPath, modulePath });
    }

    const nextPrefix = fullPath === '/' ? '' : fullPath;
    if (childrenProp) {
      const childArray = unwrapArrayLiteral(childrenProp.initializer);
      if (childArray) {
        await collectRoutesFromArray({
          ...context,
          arrayLiteral: childArray,
          pathPrefix: nextPrefix
        });
      }
    }

    if (childImport) {
      const childFile = resolveChildRouteFile(
        currentDir,
        childImport.specifier
      );
      if (childFile) {
        await traverseRoutes(childFile, nextPrefix, result, {
          rootDir,
          visitedFiles,
          exportName: childImport.exportName
        });
      }
    }
  }
}

function upsertRoute(result: DiscoveredRoute[], entry: DiscoveredRoute): void {
  const existingIndex = result.findIndex(item => item.path === entry.path);
  if (existingIndex === -1) {
    result.push(entry);
    return;
  }
  result[existingIndex] = entry;
}

function isSkippedPath(routePath: string): boolean {
  return routePath === '**' || routePath.includes(':');
}

function joinRoutePath(prefix: string, segment: string): string {
  const cleanPrefix = prefix.replace(/^\/+|\/+$/g, '');
  const cleanSegment = segment.replace(/^\/+|\/+$/g, '');
  const combined = [cleanPrefix, cleanSegment].filter(Boolean).join('/');
  return combined ? `/${combined}` : '/';
}

function resolveModuleFolder(
  currentDir: string,
  specifier: string,
  rootDir: string
): string {
  const target = resolve(currentDir, specifier);
  const rel = relative(rootDir, dirname(target)).split('\\').join('/');
  return `/${posix.normalize(rel)}`;
}

function resolveChildRouteFile(
  currentDir: string,
  specifier: string
): string | undefined {
  const base = resolve(currentDir, specifier);
  const candidates = [`${base}.ts`, base, resolve(base, 'index.ts')];
  return candidates.find(candidate => existsSync(candidate));
}

function extractDynamicImport(
  node: ts.Expression
): DynamicImportInfo | undefined {
  let specifier: string | undefined;
  let exportName: string | undefined;

  function visit(current: ts.Node): void {
    if (
      ts.isCallExpression(current) &&
      current.expression.kind === ts.SyntaxKind.ImportKeyword &&
      current.arguments.length > 0
    ) {
      specifier = readStringLiteral(current.arguments[0]);
    }
    if (
      ts.isPropertyAccessExpression(current) &&
      current.name.text !== 'then' &&
      ts.isIdentifier(current.expression)
    ) {
      exportName = current.name.text;
    }
    ts.forEachChild(current, visit);
  }

  visit(node);
  return specifier ? { specifier, exportName } : undefined;
}

function resolveStaticComponentImport(
  componentProp: ts.PropertyAssignment | undefined,
  staticImports: Map<string, string>
): string | undefined {
  if (!componentProp || !ts.isIdentifier(componentProp.initializer)) {
    return undefined;
  }
  return staticImports.get(componentProp.initializer.text);
}

function findObjectProperty(
  obj: ts.ObjectLiteralExpression,
  propertyName: string
): ts.PropertyAssignment | undefined {
  return obj.properties.find(
    (prop): prop is ts.PropertyAssignment =>
      ts.isPropertyAssignment(prop) &&
      (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name)) &&
      prop.name.text === propertyName
  );
}

function readObjectStringProperty(
  obj: ts.ObjectLiteralExpression,
  propertyName: string
): string | undefined {
  const prop = findObjectProperty(obj, propertyName);
  return prop ? readStringLiteral(prop.initializer) : undefined;
}

function readStringLiteral(node: ts.Node): string | undefined {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }
  return undefined;
}

function unwrapArrayLiteral(
  node: ts.Expression
): ts.ArrayLiteralExpression | undefined {
  if (ts.isArrayLiteralExpression(node)) {
    return node;
  }
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) {
    return unwrapArrayLiteral(node.expression);
  }
  return undefined;
}

function hasExportModifier(node: ts.VariableStatement): boolean {
  return Boolean(
    node.modifiers?.some(mod => mod.kind === ts.SyntaxKind.ExportKeyword)
  );
}
