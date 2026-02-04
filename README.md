# Apollo Client v4 Breaking Change: Synchronous Subscription Emission

## Summary

Apollo Client v4 introduces a breaking change due to its switch from `zen-observable` to RxJS 7. This causes `watchQuery.subscribe()` to emit **synchronously** when data is already in the cache (e.g., with `fetchPolicy: 'cache-only'`).

## The Problem

Code that references the subscription variable inside the callback breaks:

```javascript
// ❌ BROKEN in Apollo v4 - ReferenceError
const dataSubscriber = client.watchQuery({
  query: MY_QUERY,
  fetchPolicy: 'cache-only',
}).subscribe((result) => {
  if (someCondition) {
    dataSubscriber.unsubscribe(); // Cannot access 'dataSubscriber' before initialization
  }
});
```

### Error Messages

In development:
```
ReferenceError: Cannot access 'dataSubscriber' before initialization
```

In production (minified):
```
ReferenceError: can't access lexical declaration 'f' before initialization
```

With RxJS error wrapper:
```
UnsubscriptionError: 1 errors occurred during unsubscription:
1) ReferenceError: can't access lexical declaration 'f' before initialization
```

## Why This Happens

1. **Apollo v3** used `zen-observable` which deferred emissions to the next microtask
2. **Apollo v4** uses RxJS 7 which can emit synchronously
3. When cache already has data + `fetchPolicy: 'cache-only'`, the callback fires **before** the assignment completes
4. The `const`/`let` variable is still in the "temporal dead zone" when accessed

## The Fix

Use a ref/wrapper object that exists before the subscription is created:

```javascript
// ✅ WORKS in Apollo v4
const subscriptionRef = { current: null };

subscriptionRef.current = client.watchQuery({
  query: MY_QUERY,
  fetchPolicy: 'cache-only',
}).subscribe((result) => {
  if (someCondition) {
    subscriptionRef.current?.unsubscribe(); // Safe - object exists, property may be null
  }
});
```

### Why This Works

1. The `subscriptionRef` object is created **before** `subscribe()` is called
2. When the callback fires synchronously, `subscriptionRef` exists (though `.current` is `null`)
3. Optional chaining (`?.`) safely handles the `null` case during synchronous emission
4. After `subscribe()` returns, `.current` is assigned the subscription for future calls

## Running the Reproduction

```bash
npm install
npm run repro
```

## Files

- `repro.mjs` - Minimal reproduction demonstrating the breaking change and fix
- `package.json` - Dependencies (Apollo Client 4.1.3, RxJS 7.8.2)

## Affected Versions

- **Apollo Client**: 4.x (uses RxJS 7)
- **Not affected**: Apollo Client 3.x (uses zen-observable)
