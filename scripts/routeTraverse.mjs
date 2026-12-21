import { existsSync, readFileSync } from 'node:fs';
import { dirname, posix, relative, resolve } from 'node:path';
import ts from 'typescript';

/**
 * Walks Angular route definitions starting at `entryFile` using the TypeScript
 * AST so route scanning never executes application code or aborts on redirects
 * and inline components.
 */
export async function traverseRoutes(
  entryFile,
  pathPrefix = '',
  result = [],
  options = {}
) {
  const rootDir = options.rootDir ?? process.cwd();
  const visitedFiles = options.visitedFiles ?? new Set();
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

function parseRouteFile(filePath) {
  const content = readFileSync(filePath, 'utf8');
  return ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true);
}

function collectStaticImports(sourceFile) {
  const imports = new Map();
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

function findRouteArrayLiterals(sourceFile, preferredExport) {
  const namedArrays = new Map();
  const exportedArrays = [];
  let defaultArray;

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
          exportedArrays.push({ name: decl.name.text, node: arrayNode });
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
    return [namedArrays.get(preferredExport)];
  }
  if (exportedArrays.length > 0) {
    return exportedArrays.map(entry => entry.node);
  }
  return defaultArray ? [defaultArray] : [];
}

async function collectRoutesFromArray(context) {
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

    if (componentImport && fullPath !== '/') {
      const modulePath = resolveModuleFolder(
        currentDir,
        componentImport,
        rootDir
      );
      upsertRoute(result, { path: fullPath, modulePath });
    } else if (childImport && fullPath !== '/') {
      const modulePath = resolveModuleFolder(
        currentDir,
        childImport.specifier,
        rootDir
      );
      upsertRoute(result, { path: fullPath, modulePath });
    }

    if (childrenProp) {
      const childArray = unwrapArrayLiteral(childrenProp.initializer);
      if (childArray) {
        await collectRoutesFromArray({
          ...context,
          arrayLiteral: childArray,
          pathPrefix: fullPath === '/' ? '' : fullPath
        });
      }
    }

    if (childImport) {
      const childFile = resolveChildRouteFile(
        currentDir,
        childImport.specifier
      );
      if (childFile) {
        await traverseRoutes(
          childFile,
          fullPath === '/' ? '' : fullPath,
          result,
          {
            rootDir,
            visitedFiles,
            exportName: childImport.exportName
          }
        );
      }
    }
  }
}

function upsertRoute(result, entry) {
  const existingIndex = result.findIndex(item => item.path === entry.path);
  if (existingIndex === -1) {
    result.push(entry);
    return;
  }
  result[existingIndex] = entry;
}

function isSkippedPath(routePath) {
  return routePath === '**' || routePath.includes(':');
}

function joinRoutePath(prefix, segment) {
  const cleanPrefix = prefix.replace(/^\/+|\/+$/g, '');
  const cleanSegment = segment.replace(/^\/+|\/+$/g, '');
  const combined = [cleanPrefix, cleanSegment].filter(Boolean).join('/');
  return combined ? `/${combined}` : '/';
}

function resolveModuleFolder(currentDir, specifier, rootDir) {
  const target = resolve(currentDir, specifier);
  const rel = relative(rootDir, dirname(target)).split('\\').join('/');
  return `/${posix.normalize(rel)}`;
}

function resolveChildRouteFile(currentDir, specifier) {
  const base = resolve(currentDir, specifier);
  const candidates = [`${base}.ts`, base, resolve(base, 'index.ts')];
  return candidates.find(candidate => existsSync(candidate));
}

function extractDynamicImport(node) {
  let specifier;
  let exportName;

  function visit(current) {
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

function resolveStaticComponentImport(componentProp, staticImports) {
  if (!componentProp || !ts.isIdentifier(componentProp.initializer)) {
    return undefined;
  }
  return staticImports.get(componentProp.initializer.text);
}

function findObjectProperty(obj, propertyName) {
  return obj.properties.find(
    prop =>
      ts.isPropertyAssignment(prop) &&
      (ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name)) &&
      prop.name.text === propertyName
  );
}

function readObjectStringProperty(obj, propertyName) {
  const prop = findObjectProperty(obj, propertyName);
  return prop ? readStringLiteral(prop.initializer) : undefined;
}

function readStringLiteral(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }
  return undefined;
}

function unwrapArrayLiteral(node) {
  if (ts.isArrayLiteralExpression(node)) {
    return node;
  }
  if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node)) {
    return unwrapArrayLiteral(node.expression);
  }
  return undefined;
}

function hasExportModifier(node) {
  return Boolean(
    node.modifiers?.some(mod => mod.kind === ts.SyntaxKind.ExportKeyword)
  );
}
