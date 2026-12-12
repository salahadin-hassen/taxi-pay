# TaxiPay Jimma: jury Q&A prep

Short, honest answers for the six-minute Q&A. Each answer can be said in 20 to 40 seconds. If we don't know something, say so and give the next step.

## Prototype and Open Payments

**Is the payment real or a mock-up?**
Both modes exist and both are labelled. *Live test network* makes real Open Payments calls on the Interledger test network with play money: it resolves both wallet addresses, creates an incoming payment, quotes, gets an interactive grant, creates the outgoing payment and polls until it arrives. *Simulated* is the backup if Wi-Fi fails, and every screen in it says "Simulated".

**Where are the keys? Does the phone hold them?**
No. The client key lives only on the server, as a Cloudflare Worker secret. The phone never sees a key or a token, and TaxiPay never holds funds: money moves between the two wallets.

**Why does the rider pay €16 for a €15 fare in the demo?**
That is the test wallet's own fee, shown in the quote *before* the rider approves. The driver receives the full fare. This is how Open Payments quotes work, and it is the point of the fee slide.

**What does the grant allow?**
Only one outgoing payment, capped at the quoted debit amount, for this rider's wallet. Even a compromised TaxiPay server couldn't charge more than the rider approved.

## Fraud, edge cases, failure

**Someone sticks their own QR over the driver's.**
The rider sees the driver's name and plate before paying, so a swapped code shows the wrong taxi. In the pilot, stickers are tamper-evident and issued by the association agent.

**What if the rider pays twice?**
Each payment session creates at most one outgoing payment. The server claims the session atomically when the wallet sends the rider back, so a double tap or a replayed link does nothing. The wallet grant is also capped at the quoted amount, so even a second attempt would be refused by the wallet. After a timeout we check the status first, and we never resend blindly.

**What if consent is declined or abandoned?**
Nothing is charged. The incoming payment on the driver's wallet expires after 10 minutes, and the session is deleted after an hour.

**The signal drops mid-payment.**
The payment in progress is saved on the phone, so a refresh or reconnect resumes the status check. A dropped connection pauses the check; it never triggers a retry.

**Could someone forge the return link from the wallet?**
No. The wallet signs its return with a GNAP hash over our nonces. If it doesn't match, nothing is paid. Return addresses are checked as whole origins, new payments are rate limited per address, and a rider can't pay their own wallet. All of this is covered by unit tests.

## Local ecosystem and adapters

**Ethiopian wallets don't speak Open Payments. How does this work in Jimma?**
A provider runs Rafiki, the open-source Open Payments and Interledger node, in front of its own ledger. Riders keep the wallet they already have and balances stay in birr. We haven't spoken to a provider yet. That conversation, and NBE regulatory requirements, are the first steps after the hackathon.

**Why would a wallet provider do this?**
Being reachable from other wallets makes their wallet useful at every taxi, not only where drivers use the same provider. Rafiki is free and open source, so the cost is integration work, not licences.

**Why not just use one provider's merchant QR?**
That only works if rider and driver use the same provider. Interledger settles between providers, so the driver doesn't need to carry five stickers.

## Accessibility, low bandwidth, USSD

**What about riders without smartphones or data?**
The USSD channel is planned. You can try the menu today at /#/ussd: taxi code, check the driver, the wallet's own PIN screen with the fee shown, SMS receipts, and a session timeout that charges nothing. It's simulated in the browser. For real, the same steps run on our server behind a mobile operator's USSD gateway and short code, then make the same Open Payments calls.

**How light is the app?**
The first visit transfers about 210 KB. After that the installed web app opens offline. It comes in English, Afaan Oromoo and Amharic; the Oromo and Amharic text are drafts that native speakers will review before the pilot.

## Business and feasibility

**How do you make money?**
Nothing per ride in the pilot. At scale we propose a small flat monthly plan for drivers and a micro-fare tier with wallet providers. These are proposals; we haven't validated pricing yet.

**What does the pilot cost?**
Hosting runs on Cloudflare's free tier today. The real costs are stickers, agent time at the station, and wallet integration, which the provider does.

**Have you talked to drivers or riders?**
Not formally yet. The problem slide describes what we see every day. Structured rider and driver interviews come before the pilot.

## Team

**Who did what?** *(fill in before the pitch: one line per member, such as development, design, business/research, and pitch)*
