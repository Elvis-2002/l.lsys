# L.L Ledger: GitHub Pages + Firebase (one owner, one attendant)

## Setup
1. **Firebase console > Authentication**: turn on Email/Password. Add two users: the owner and the attendant. In Authentication > Settings > User actions, switch OFF "Enable create (sign-up)" so nobody else can make an account.
2. **Firestore Database** must exist. In `cloud.js` paste `apiKey` and `appId` from Project settings > Your apps > Web app.
3. **Rules**: open `firestore.rules`, replace `OWNER_EMAIL_HERE` and `ATTENDANT_EMAIL_HERE` with the two login emails (lowercase), then paste the whole file into Firestore > Rules and Publish. Do this in the console. Do not commit your real emails to a public repository. If another app uses the same Firebase project, merge instead of replacing.
4. **GitHub**: put the files in the root of the repository and push to `main`. In Settings > Pages set Source to **GitHub Actions**.
5. Open the site on each phone, sign in, and use "Add to Home Screen".

There are no staff records to create and nothing to approve. The email you sign in with decides the role. To change the attendant later, change the email in the rules and add the new user in Authentication.

**Attendant:** records sales and searches stock and bikes. Cannot see buying costs, profit or expenses, and cannot delete or edit.
**Owner:** everything.

## App lock (PIN)
Each person can set a 4 to 6 digit PIN on their own phone with the shield button at the top. The PIN is stored only on that phone, never in Firebase, so nobody else (not even the admin) can see it. "Forgot PIN" signs the person out so they log in again with their password. It keeps casual snoopers out; it is not a replacement for the Firebase login.


## Credit deposit
A credit sale can start with a deposit (cash or Mobile Money). The deposit is saved as the customer's first payment. Attendants may record a deposit only together with a credit sale; all other debtor payments stay with the owner. The day-close count is the check: every deposit counts as money received, so the cash you count must match.
