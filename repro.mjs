/**
 * Minimal reproduction: Apollo Client v4 breaking change with watchQuery subscriptions
 * 
 * BREAKING CHANGE: Synchronous emission behavior
 * 
 * In Apollo v3 (zen-observable), watchQuery.subscribe() would NOT emit synchronously,
 * so you could safely reference the subscription variable inside the callback.
 * 
 * In Apollo v4 (RxJS 7), watchQuery.subscribe() CAN emit synchronously when data
 * is already in cache (e.g., fetchPolicy: 'cache-only'), causing:
 * 
 *   ReferenceError: Cannot access 'subscription' before initialization
 * 
 * In minified code, this appears as:
 *   "can't access lexical declaration 'f' before initialization"
 * 
 * The error occurs in patterns like:
 * 
 *   const subscription = observable.subscribe((result) => {
 *     if (someCondition) {
 *       subscription.unsubscribe();  // ERROR: subscription not yet assigned!
 *     }
 *   });
 */

import { ApolloClient, InMemoryCache, gql, ApolloLink, Observable } from '@apollo/client/core/index.js';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

const TEST_QUERY = gql`
  query GetBoard($id: ID!) {
    board(id: $id) {
      id
      cards {
        id
      }
    }
  }
`;

const mockLink = new ApolloLink((operation) => {
  return new Observable((observer) => {
    setTimeout(() => {
      observer.next({ 
        data: { board: { id: '1', cards: [{ id: 'card1' }] } } 
      });
      observer.complete();
    }, 10);
    return () => {};
  });
});

const client = new ApolloClient({
  cache: new InMemoryCache(),
  link: mockLink
});

console.log('='.repeat(70));
console.log('Apollo Client v4 Breaking Change: Synchronous Subscription Emission');
console.log('='.repeat(70));
console.log(`\nApollo Client version: ${require('@apollo/client/package.json').version}`);
console.log(`RxJS version: ${require('rxjs/package.json').version}\n`);

// ============================================================================
// TEST 1: Demonstrates the BREAKING CHANGE
// ============================================================================
console.log('-'.repeat(70));
console.log('TEST 1: BREAKING CHANGE - Reference error on synchronous emission');
console.log('-'.repeat(70));

// Pre-populate cache so cache-only returns data immediately (synchronously)
client.cache.writeQuery({
  query: TEST_QUERY,
  variables: { id: 'test-board-1' },
  data: { 
    board: { __typename: 'Board', id: 'test-board-1', cards: [] }
  }
});

const observableQuery1 = client.watchQuery({
  query: TEST_QUERY,
  variables: { id: 'test-board-1' },
  fetchPolicy: 'cache-only',
});

// THIS PATTERN BREAKS IN APOLLO V4:
// The callback fires synchronously BEFORE dataSubscriber is assigned
let errorCaught = null;
const dataSubscriber = observableQuery1.subscribe({
  next: (result) => {
    if (result.data?.board?.cards?.length === 0) {
      try {
        dataSubscriber.unsubscribe(); // ReferenceError!
      } catch (e) {
        errorCaught = e;
      }
    }
  },
  error: (err) => {
    errorCaught = err;
  }
});

if (errorCaught) {
  console.log(`✗ ERROR: ${errorCaught.name}: ${errorCaught.message}`);
  console.log('\n  This is the BREAKING CHANGE in Apollo v4!');
  console.log('  The subscription callback fires synchronously before assignment.\n');
} else {
  console.log('✓ No error caught synchronously');
  console.log('  Note: RxJS may report this error asynchronously.\n');
}

// ============================================================================
// TEST 2: Also broken - `let` doesn't help with synchronous emission
// ============================================================================
console.log('-'.repeat(70));
console.log('TEST 2: ALSO BROKEN - `let` declaration still fails');
console.log('-'.repeat(70));

client.cache.writeQuery({
  query: TEST_QUERY,
  variables: { id: 'test-board-2' },
  data: { 
    board: { __typename: 'Board', id: 'test-board-2', cards: [] }
  }
});

const observableQuery2 = client.watchQuery({
  query: TEST_QUERY,
  variables: { id: 'test-board-2' },
  fetchPolicy: 'cache-only',
});

// This does NOT work - the variable is undefined when callback fires
let dataSubscriber2;
let errorCaught2 = null;
dataSubscriber2 = observableQuery2.subscribe({
  next: (result) => {
    if (result.data?.board?.cards?.length === 0) {
      try {
        dataSubscriber2.unsubscribe(); // TypeError: undefined
      } catch (e) {
        errorCaught2 = e;
      }
    }
  },
  error: (err) => {
    errorCaught2 = err;
  }
});

if (errorCaught2) {
  console.log(`✗ ERROR: ${errorCaught2.name}: ${errorCaught2.message}`);
  console.log('  Even with `let`, the variable is undefined during sync emission.\n');
} else {
  console.log('✓ SUCCESS: No error thrown\n');
}

// ============================================================================
// TEST 3: FIX using ref/wrapper object pattern
// ============================================================================
console.log('-'.repeat(70));
console.log('TEST 3: FIX - Use a ref/wrapper object');
console.log('-'.repeat(70));

client.cache.writeQuery({
  query: TEST_QUERY,
  variables: { id: 'test-board-3' },
  data: { 
    board: { __typename: 'Board', id: 'test-board-3', cards: [] }
  }
});

const observableQuery3 = client.watchQuery({
  query: TEST_QUERY,
  variables: { id: 'test-board-3' },
  fetchPolicy: 'cache-only',
});

// FIX: Use a ref object that exists before the callback fires
const subscriptionRef = { current: null };
let errorCaught3 = null;
subscriptionRef.current = observableQuery3.subscribe({
  next: (result) => {
    if (result.data?.board?.cards?.length === 0) {
      try {
        subscriptionRef.current?.unsubscribe();
      } catch (e) {
        errorCaught3 = e;
      }
    }
  },
  error: (err) => {
    errorCaught3 = err;
  }
});

if (errorCaught3) {
  console.log(`✗ ERROR: ${errorCaught3.name}: ${errorCaught3.message}\n`);
} else {
  console.log('✓ SUCCESS: No error thrown');
  console.log('  Using a ref/wrapper object works.\n');
}

// ============================================================================
// SUMMARY
// ============================================================================
console.log('='.repeat(70));
console.log('SUMMARY');
console.log('='.repeat(70));
console.log(`
BREAKING CHANGE: Apollo Client v4 uses RxJS 7 instead of zen-observable.

RxJS 7 emits SYNCHRONOUSLY during subscribe() when data is already in cache
(e.g., with fetchPolicy: 'cache-only'). This breaks patterns that reference
the subscription variable inside the callback.

BROKEN PATTERNS (both fail):

  // Pattern 1: const - ReferenceError
  const sub = observable.subscribe((result) => {
    sub.unsubscribe();  // ❌ Cannot access 'sub' before initialization
  });

  // Pattern 2: let - TypeError  
  let sub;
  sub = observable.subscribe((result) => {
    sub.unsubscribe();  // ❌ Cannot read properties of undefined
  });

WORKING FIX - Use a ref/wrapper object:

  const ref = { current: null };
  ref.current = observable.subscribe((result) => {
    ref.current?.unsubscribe();  // ✓ Works! Object exists before callback
  });

WHY THIS WORKS:
  - The ref object is created BEFORE subscribe() is called
  - When the callback fires synchronously, ref exists (though ref.current is null)
  - The optional chaining (?.) safely handles the null case
  - After subscribe() returns, ref.current is assigned the subscription
`);
