Database index recommendation

✅ For reliable low-latency joins, ensure the following indexes exist in your Postgres/Supabase database:

- `attendance(room_id)`
- `participants(room_id)`

You can run the provided SQL in `scripts/db/create-roomid-indexes.sql` using Supabase SQL editor or psql to create these indexes.

These indexes significantly reduce latency for joins and attendance lookups and are recommended for production deployments.
