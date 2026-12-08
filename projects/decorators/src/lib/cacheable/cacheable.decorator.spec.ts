import {Cacheable, CacheOptions} from './cacheable.decorator';
import {fakeAsync, flushMicrotasks, tick, waitForAsync} from '@angular/core/testing';
import {timer} from 'rxjs';
import {map} from 'rxjs/operators';

class TestClass {

  @Cacheable()
  simpleValue() {
    return this.dataProvider();
  }

  @Cacheable()
  promiseValue() {
    return timer(1000).toPromise()
      .then(() => this.dataProvider());
  }

  @Cacheable()
  observableValue() {
    return timer(1000)
      .pipe(
        map(() => this.dataProvider())
      );
  }

  dataProvider() {
    return true;
  }

}

describe('cacheable decorator', () => {

  let testClass: TestClass;
  beforeEach(() => {
    testClass = new TestClass();
  });

  it('should cache simple functions', waitForAsync(() => {
    spyOn(testClass, 'dataProvider').and.callThrough();

    const result1 = testClass.simpleValue();

    expect(result1).toBeTruthy();

    const result2 = testClass.simpleValue();
    expect(result2).toBeTruthy();

    expect(testClass.dataProvider).toHaveBeenCalledTimes(1);
  }));

  it('should cache promise functions', waitForAsync(() => {
    spyOn(testClass, 'dataProvider').and.callThrough();

    testClass.observableValue().subscribe(result1 => {
      expect(result1).toBeTruthy();

      testClass.observableValue().subscribe(result2 => {
        expect(result2).toBeTruthy();

        expect(testClass.dataProvider).toHaveBeenCalledTimes(1);
      });
    });
  }));

});

describe('cacheable decorator lifetime', () => {

  // The cache lives in the decorator closure, so every test builds its own class
  function createTestClass(options?: Partial<CacheOptions>) {
    class LifetimeTestClass {

      calls = 0;

      @Cacheable(options)
      simpleValue() {
        return this.dataProvider();
      }

      @Cacheable(options)
      promiseValue() {
        return Promise.resolve().then(() => this.dataProvider());
      }

      @Cacheable(options)
      observableValue() {
        return timer(100)
          .pipe(
            map(() => this.dataProvider())
          );
      }

      dataProvider() {
        return ++this.calls;
      }

    }

    return new LifetimeTestClass();
  }

  it('should return the cached value until the lifetime has passed', fakeAsync(() => {
    const testClass = createTestClass({lifetime: 1000});

    expect(testClass.simpleValue()).toBe(1);
    tick(999);
    expect(testClass.simpleValue()).toBe(1);
    expect(testClass.calls).toBe(1);
  }));

  it('should call the method again once the lifetime has passed', fakeAsync(() => {
    const testClass = createTestClass({lifetime: 1000});

    expect(testClass.simpleValue()).toBe(1);
    tick(1000);
    expect(testClass.simpleValue()).toBe(2);
    expect(testClass.calls).toBe(2);
  }));

  it('should start a new lifetime when the value is refreshed', fakeAsync(() => {
    const testClass = createTestClass({lifetime: 1000});

    expect(testClass.simpleValue()).toBe(1);
    tick(1000);
    expect(testClass.simpleValue()).toBe(2);
    tick(999);
    expect(testClass.simpleValue()).toBe(2);
    tick(1);
    expect(testClass.simpleValue()).toBe(3);
  }));

  it('should expire cached promise results', fakeAsync(() => {
    const testClass = createTestClass({lifetime: 1000});
    const results = [];

    testClass.promiseValue().then(value => results.push(value));
    flushMicrotasks();
    testClass.promiseValue().then(value => results.push(value));
    flushMicrotasks();
    expect(results).toEqual([1, 1]);

    tick(1000);
    testClass.promiseValue().then(value => results.push(value));
    flushMicrotasks();
    expect(results).toEqual([1, 1, 2]);
  }));

  it('should expire cached observable results', fakeAsync(() => {
    const testClass = createTestClass({lifetime: 1000});
    const results = [];

    testClass.observableValue().subscribe(value => results.push(value));
    tick(100);
    testClass.observableValue().subscribe(value => results.push(value));
    expect(results).toEqual([1, 1]);

    // the lifetime is counted from the moment the value has been received
    tick(1000);
    testClass.observableValue().subscribe(value => results.push(value));
    tick(100);
    expect(results).toEqual([1, 1, 2]);
  }));

  it('should not keep the value when the lifetime is 0', fakeAsync(() => {
    const testClass = createTestClass({lifetime: 0});

    expect(testClass.simpleValue()).toBe(1);
    expect(testClass.simpleValue()).toBe(2);
  }));

  it('should never expire without the lifetime option', fakeAsync(() => {
    const withoutOptions = createTestClass();
    const withEmptyOptions = createTestClass({});
    const withNullLifetime = createTestClass({lifetime: null});

    [withoutOptions, withEmptyOptions, withNullLifetime].forEach(testClass => {
      expect(testClass.simpleValue()).toBe(1);
      tick(24 * 60 * 60 * 1000);
      expect(testClass.simpleValue()).toBe(1);
      expect(testClass.calls).toBe(1);
    });
  }));

});
