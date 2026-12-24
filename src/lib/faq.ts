// Questions and answers shown on the home page and /faq (the existing site copy, plus how quotes work).
export const HOME_FAQ = [
  {
    "question": "What areas does CleanGuys serve?",
    "answer": "CleanGuys serves Toronto and the Greater Toronto Area, including Mississauga, Brampton, Vaughan, Markham, Richmond Hill, Oakville, Etobicoke, Scarborough, and North York."
  },
  {
    "question": "What exterior property services does CleanGuys offer?",
    "answer": "CleanGuys offers window cleaning, gutter cleaning, pressure washing, driveway sealing, landscaping, snow removal, and junk removal for both residential and commercial properties."
  },
  {
    "question": "Is CleanGuys insured?",
    "answer": "Yes, crews are insured. Every crew company that takes a CleanGuys job must show us proof of liability insurance and its WSIB papers first. When a document expires, they get no new jobs until it is renewed."
  },
  {
    "question": "How do I get a free estimate from CleanGuys?",
    "answer": "Request a free estimate by filling out the online form at cleanguys.ca or by calling (647) 575-3377. We respond within 1 business day."
  },
  {
    "question": "Does CleanGuys serve commercial properties?",
    "answer": "Yes, CleanGuys serves commercial clients including restaurants, retail locations, office buildings, and multi-unit properties throughout the GTA."
  }
] as const;

// How the site itself works (true of this build: the quote form, the request page, the reply time shown on the form).
export const MORE_FAQ = [
  { question: 'How does a quote request work?', answer: 'Choose the service, tell us about the property and send the form. You get an email with your request number, and we reply with a written quote within one business day.' },
  { question: 'Can I ask for several services at once?', answer: 'Yes. Tick every service you need in one request. The written quote lists each one on its own line, and we can take any of them off before you accept.' },
  { question: 'Can I send photos?', answer: 'Yes. Add up to six photos in the form, or later on your request page. They are private: only you and our team see them.' },
  { question: 'Is a quote request a booking?', answer: 'A quote request is free and creates no obligation. A job is booked only when you accept a written quote and we confirm a date with you.' },
  { question: 'What if my address is outside your area?', answer: 'The form tells you right away when an address is outside the area our crews cover. We still save your request and contact you if we can help.' },
  { question: 'Can I check on my request?', answer: 'Yes. The confirmation email has a private link to a page that shows the status of your request.' },
  { question: 'How do I book my quote?', answer: 'Your quote comes by email with a private link. Pick the date you would like, sign the service agreement online and, on larger jobs, pay the deposit by card. You are booked, and we email you the crew and the arrival window.' },
  { question: 'Do I pay a deposit?', answer: 'Only on larger jobs: a quarter of the total, paid when you book and counted toward the total. The rest is invoiced when the job is done, with a link to pay by card. E-transfer and cheque work too.' },
  { question: 'Can I change the date or cancel?', answer: 'Yes, from your account. Moving the date keeps the same price. Cancel more than 48 hours before and the deposit comes back in full; closer to the day, part of the deposit is kept, as your agreement shows.' },
  { question: 'Is paying online safe?', answer: 'Yes. Cards are taken by our payment provider in its own secure form. CleanGuys never sees or stores your card number.' }
] as const;
