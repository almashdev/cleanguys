# 0204_emails_answered: every email is answered like a form (REQ-142)

- Before: an email to hello, support, billing or privacy was only forwarded to a mailbox, and the site did not know that somebody waited.
- Now each email a person wrote becomes a new lead that names what is theirs, and is answered in the usual order: code, the website's AI, an agent, a person. Newsletters, automatic answers and pitches are set aside. The answer goes only to the address that wrote.
- A new lead or request waits one minute for an agent, not ten.
- A second form of the same day with other words, or after our answer, is a lead of its own. Before, it took the place of the first one and nobody saw it.
- Needs kit 0.114.0. The emails arrive after the release, when the mail worker of this domain is switched on (almash, email-routing.yml with answer).
- Server setting: MAIL_IN_SECRET, written by the server's own job.
