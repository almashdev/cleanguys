export const notifyEmail = async (type: string, to: string, data: object) => {
  try {
    await fetch('https://almash.ca/api/notify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${process.env.NOTIFY_SECRET}`,
      },
      body: JSON.stringify({ type, to, source: 'cleanguys', data }),
    })
  } catch (err) {
    console.error('Email notification failed:', err)
  }
}
