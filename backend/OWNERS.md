# Code Owners

| Folder | Owner | Module |
| --- | --- | --- |
| `prisma/` | Mulualem | Database schema, migrations, and seed |
| `src/app.ts` | Mulualem | Express app setup and middleware |
| `src/server.ts` | Mulualem | Server entrypoint |
| `src/config` | Mulualem | Environment and app configuration |
| `src/shared` | Mulualem | Shared utilities (auth, errors, db, etc.) |
| `src/modules/_template` | Mulualem | Module template |
| `src/modules/auth` | Mulualem | Authentication |
| `src/modules/admin-businesses` | Mulualem | Admin businesses |
| `src/modules/users` | Mulualem | Users |
| `src/modules/locations` | Mulualem | Locations |
| `tests/helpers` | Mulualem | Test helpers |
| `src/modules/products` | Hailemariam | Products |
| `src/modules/stock` | Hailemariam | Stock |
| `src/jobs` | Hailemariam | Background jobs |
| `src/modules/customers` | Hawi | Customers |
| `src/modules/orders` | Hawi | Orders |
| `src/modules/suppliers` | Hawi | Suppliers |
| `src/modules/purchases` | Hawi | Purchases |
| `src/modules/dashboard` | Manuhe | Dashboard |
| `src/modules/reports` | Manuhe | Reports |
| `docs/openapi.yaml` | Everyone (each in their own section) | API specification |

## Rules

1. Edit only your own folders.
2. A change to `prisma/schema.prisma` or `src/shared` needs approval from Mulualem.

