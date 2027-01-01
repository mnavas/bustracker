# End-to-end tests

They play a whole school day against a real install, and **erase every student, route and run in it**.
Use a copy made for testing, never the company's server.

1. Install a second copy in another folder: `./bustracker install`, admin `owner@example.com`,
   password `prueba-1234`, no email. The scripts refuse to run on any other install.
2. `node tests/e2e/api.mjs /path/to/test-copy`: joining with codes, closed doors (what a stranger, a
   parent or another driver can't read or do), a morning, an afternoon, dead zones, holidays.
3. Alerts with the page closed: give the test copy a `docker-compose.override.yml`

   ```yaml
   services:
     bustracker:
       environment:
         PUSH_TEST_HOST: 172.18.0.1:9443     # the gateway of its Docker network
         NODE_TLS_REJECT_UNAUTHORIZED: "0"   # test only
   ```

   then, right after `api.mjs`, `node tests/e2e/push.mjs /path/to/test-copy 172.18.0.1`.
