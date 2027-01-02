// Site paths to the client slice's screens (pure, so it is tested without React Native).
export const links: Record<string, string> = {
  '/account': 'ClientHome', '/account/request': 'ClientRequest', '/account/history': 'ClientHistory', '/account/notifications': 'ClientUpdates', '/account/guide': 'ClientGuide',
    '/account/settings': 'AccountSettings', '/account/jobs/:id': 'ClientJob', '/quote': 'ClientQuoteForm', '/my-request/:token': 'MyRequest', '/call/:token': 'CallBook', '/q/:token': 'ClientQuote', '/sign/:token': 'ClientSign',
    '/pay/:token': 'ClientPay', '/invoice/:token': 'ClientInvoice', '/review/:token': 'ClientReview', '/tip/:token': 'ClientTip',
    '/account/documents': 'ClientDocuments', '/gift-cards': 'GiftCards', '/refer/:token': 'MyReferrals'
};
