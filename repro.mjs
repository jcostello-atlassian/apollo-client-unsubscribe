import { ApolloClient, InMemoryCache, gql, ApolloLink, Observable } from '@apollo/client/core/index.js';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

const TEST_QUERY = gql`
  query GetItem($id: ID!) {
    item(id: $id) {
      id
      name
    }
  }
`;

const mockLink = new ApolloLink((operation) => {
  return new Observable((observer) => {
    setTimeout(() => {
      observer.next({ 
        data: { item: { id: '1', name: 'name1' } } 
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

console.log(`\nApollo Client version: ${require('@apollo/client/package.json').version}`);

// ============================================================================
// TEST 1: Demonstrates the BREAKING CHANGE
// ============================================================================
console.log('-'.repeat(70));
console.log('TEST 1: Reference error');
console.log('-'.repeat(70));

client.cache.writeQuery({
  query: TEST_QUERY,
  variables: { id: 'test-item-1' },
  data: { 
    item: { __typename: 'Item', id: 'test-item-1', name: 'name1' }
  }
});

const observableQuery1 = client.watchQuery({
  query: TEST_QUERY,
  variables: { id: 'test-item-1' },
  fetchPolicy: 'cache-only',
});

let errorCaught = null;
const dataSubscriber = observableQuery1.subscribe({
  next: () => {
    try {
      dataSubscriber.unsubscribe(); // ReferenceError!
    } catch (e) {
      errorCaught = e;
    }
  },
  error: (err) => {
    errorCaught = err;
  }
});

if (errorCaught) {
  console.log(`✗ ERROR: ${errorCaught.name}: ${errorCaught.message}`);
} else {
  console.log('✓ No error caught synchronously');
}

console.log('-'.repeat(70));
console.log('TEST 2: `let` declaration also fails');
console.log('-'.repeat(70));

client.cache.writeQuery({
  query: TEST_QUERY,
  variables: { id: 'test-item-2' },
  data: { 
    item: { __typename: 'Item', id: 'test-item-2', name: 'name2' }
  }
});

const observableQuery2 = client.watchQuery({
  query: TEST_QUERY,
  variables: { id: 'test-item-2' },
  fetchPolicy: 'cache-only',
});

let dataSubscriber2;
let errorCaught2 = null;
dataSubscriber2 = observableQuery2.subscribe({
  next: () => {
    try {
      dataSubscriber2.unsubscribe(); // Error
    } catch (e) {
      errorCaught2 = e;
    }
  },
  error: (err) => {
    errorCaught2 = err;
  }
});

if (errorCaught2) {
  console.log(`✗ ERROR: ${errorCaught2.name}: ${errorCaught2.message}`);
} else {
  console.log('✓ SUCCESS: No error thrown\n');
}

console.log('-'.repeat(70));
console.log('TEST 3: Workaround - use a ref/wrapper object and try/catch');
console.log('-'.repeat(70));

client.cache.writeQuery({
  query: TEST_QUERY,
  variables: { id: 'test-item-3' },
  data: { 
    item: { __typename: 'Item', id: 'test-item-3', name: 'name3' }
  }
});

const observableQuery3 = client.watchQuery({
  query: TEST_QUERY,
  variables: { id: 'test-item-3' },
  fetchPolicy: 'cache-only',
});

const subscriptionRef = { current: null };
let errorCaught3 = null;
subscriptionRef.current = observableQuery3.subscribe({
  next: () => {
    try {
      subscriptionRef.current?.unsubscribe();
    } catch (e) {
      errorCaught3 = e;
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
}
