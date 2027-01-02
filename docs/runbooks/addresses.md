# Address suggestions: loading the addresses

The address fields suggest addresses from our own table `app.ca_address`, filled from Statistics Canada's Open Database of Addresses (Open Government Licence, Canada). No outside service sees what a visitor types, there is no account and no fee. Until the table is filled the fields are plain text fields.

On the server, with the connection of the database owner:

1. Download and unzip the Ontario file: `https://www150.statcan.gc.ca/n1/en/pub/46-26-0001/2021001/ODA_ON_v1.zip`.
2. `DATABASE_URL=... node --experimental-strip-types scripts/addresses/load.mjs ODA_ON_v1.csv`

It keeps the municipalities of our service areas, in one step: visitors get the old addresses until the new ones stand, and a wrong or broken file changes nothing. Run it again after a new service area was added, or when Statistics Canada publishes a new version. Allow about 300 bytes of disk for each address with its index.

Admin, Settings, Visitors: `Address suggestions per hour` is the limit for each visitor. 0 turns the suggestions off.
