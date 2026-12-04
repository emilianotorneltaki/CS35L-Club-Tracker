## Running the tests

The client and server each have their own tests, which use Node's built-in test
runner:

```
npm --prefix server test
npm --prefix client test
```

End-to-end tests drive a real browser through the whole app (client, server
and a separate **test** Supabase project). 

```
npm run test:e2e          # runs every end-to-end test (stop npm run dev first)
```

