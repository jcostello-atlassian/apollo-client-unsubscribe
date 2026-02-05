### Running the Reproduction

```bash
npm install
npm run repro
```


### Works on v3, breaks on v4

```typescript
const dataSubscriber = client.watchQuery({
  query: MY_QUERY,
}).subscribe((result) => {
  if (someCondition) {
    dataSubscriber.unsubscribe(); // Throws UnsubscriptionError ReferenceError: can't access lexical declaration 'subscription' before initialization
  }
});
```

UnsubscriptionError: 1 errors occurred during unsubscription:
ReferenceError: can't access lexical declaration 'f' before initialization

### Workaround on v4

```typescript
const dataSubscriberRef = { current: null };
dataSubscriberRef.current = client.watchQuery({
  query: MY_QUERY,
}).subscribe((result) => {
  if (someCondition) {
    try {
      dataSubscriberRef.current?.unsubscribe();
    } catch {
      // Apollo Client v4 can throw errors when unsubscribing
    }
  }
});
```


