import { describe, expect, it } from 'vitest';

import {
  create,
  Provide,
  providerSymbol,
  simpleInject
} from './simple-injector.service';

class Logger {}
class Api {
  logger = simpleInject(Logger);
}

describe('simpleInject', () => {
  it('nearest provider wins, parents are reused, and siblings stay isolated', () => {
    @Provide(Logger)
    class ShadowChild {
      logger = simpleInject(Logger);
    }

    @Provide(Api)
    class ReuseChild {
      api = simpleInject(Api);
      getLogger() {
        return simpleInject(Logger, this);
      }
    }

    @Provide(Logger)
    class Page {
      logger = simpleInject(Logger);
      reuser = create(ReuseChild);
      shadow = create(ShadowChild);
      later() {
        return simpleInject(Logger, this);
      }
    }

    const page = create(Page);
    expect(page.reuser.api.logger).toBe(page.logger);
    expect(page.reuser.getLogger()).toBe(page.logger);
    expect(page.shadow.logger).not.toBe(page.logger);
    expect(page.later()).toBe(page.logger);
    // scope was popped after Page constructed, so outside resolves from root
    expect(simpleInject(Logger)).not.toBe(page.logger);
  });

  it('isolates sibling scopes across multiple children and grandchildren', () => {
    class CartService {}
    class ProductService {}

    class ProductImage {
      product = simpleInject(ProductService);
      cart = simpleInject(CartService);
      // Called after construction (when currentScope is back to root) to verify
      // `create()` saved the inherited scope on non-@Provide instances too.
      getProduct() {
        return simpleInject(ProductService, this);
      }
    }

    class ProductImageGallery {
      product = simpleInject(ProductService);
      image = create(ProductImage);
      // Same post-construction check one level higher.
      getProduct() {
        return simpleInject(ProductService, this);
      }
    }

    class ProductDetails {
      product = simpleInject(ProductService);
      cart = simpleInject(CartService);
    }

    @Provide(ProductService)
    class PitchedProduct {
      product = simpleInject(ProductService);
      gallery = create(ProductImageGallery);
      details = create(ProductDetails);
      addDetailsLater() {
        return create(ProductDetails, this);
      }
    }

    @Provide(CartService)
    class PitchedProducts {
      cart = simpleInject(CartService);
      products = [
        create(PitchedProduct),
        create(PitchedProduct),
        create(PitchedProduct)
      ];
    }

    const list = create(PitchedProducts);
    const [first, second, third] = list.products;

    // every sibling PitchedProduct gets its own ProductService
    expect(new Set(list.products.map(p => p.product)).size).toBe(3);

    // each sibling's children and grandchildren share its own ProductService and the parent CartService
    for (const item of list.products) {
      expect(item.gallery.product).toBe(item.product);
      expect(item.gallery.getProduct()).toBe(item.product);
      expect(item.gallery.image.product).toBe(item.product);
      expect(item.gallery.image.getProduct()).toBe(item.product);
      expect(item.details.product).toBe(item.product);
      expect(item.addDetailsLater().product).toBe(item.product);

      expect(item.gallery.image.cart).toBe(list.cart);
      expect(item.details.cart).toBe(list.cart);
      expect(item.addDetailsLater().cart).toBe(list.cart);
    }

    // children of different siblings never share ProductService
    expect(first.gallery.image.product).not.toBe(second.details.product);
    expect(second.gallery.product).not.toBe(third.gallery.product);
    expect((first as any)[providerSymbol].identifier).toBe(PitchedProduct);
  });

  it('instantiates providers lazily so declaration order does not matter', () => {
    @Provide(Api, Logger)
    class Page {
      api = simpleInject(Api);
      later() {
        return simpleInject(Logger, this);
      }
    }

    const page = create(Page);
    expect(page.later()).toBe(page.api.logger);
  });

  it('honors @Provide on classes created via simpleInject', () => {
    @Provide(Logger)
    class ScopedService {
      logger = simpleInject(Logger);
    }

    const service = simpleInject(ScopedService);
    expect(service.logger).not.toBe(simpleInject(Logger));
  });
});
