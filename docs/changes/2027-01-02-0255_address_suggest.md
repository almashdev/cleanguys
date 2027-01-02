# Address fields suggest addresses (0255)

- The address field suggests addresses after the number and a few letters of the street: on the quote form, a client's settings and request form, the request form of partner sites, and the business address of a crew company, on the website and in the app. A choice fills the address, the city and the postal code. Typing by hand always works.
- The addresses are our own copy of Statistics Canada's Open Database of Addresses (Open Government Licence, Canada, named under the list). No outside service sees what is typed, and there is no account and no fee.
- Nothing is suggested until the file is loaded on the server: docs/runbooks/addresses.md. The loader keeps the municipalities we serve.
- Setting: Visitors, Address suggestions per hour (300 for one visitor, 0 turns them off).
- Staff have no form that holds an address (a job takes it from the request), so there is no staff field.

Migration: 0255_address_suggest
Guide: customer (Get a quote), admin (Settings)
