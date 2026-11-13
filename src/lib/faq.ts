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
    "answer": "Yes, CleanGuys is fully insured for all residential and commercial exterior property services across the GTA."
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
  { question: 'Is a quote request a booking?', answer: 'A quote request is free and creates no obligation. A job is booked only when you accept a written quote and we confirm a date with you.' },
  { question: 'What if my address is outside your area?', answer: 'The form tells you right away when an address is outside the area our crews cover. We still save your request and contact you if we can help.' },
  { question: 'Can I check on my request?', answer: 'Yes. The confirmation email has a private link to a page that shows the status of your request.' }
] as const;
