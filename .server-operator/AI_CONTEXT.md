# Server Operator AI Context

This project uses Server Operator shortcuts in:

`.server-operator/*.serop`

## What agents should do

1. Keep reusable deploy and operations commands in `.serop` files.
2. Use section format:

```txt
[Name]
command step 1
command step 2
```

3. Commands inside one section run together with `&&` in Server Operator.
4. One-line shortcuts are allowed:

```txt
Quick logs = docker compose logs --tail=100 backend
```
