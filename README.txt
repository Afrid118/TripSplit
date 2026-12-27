TripSplit Alpine
Developed by AFRID

Extract the ZIP and open index.html in Chrome, Safari or Edge.
The calculator works offline. No sign-in or installation is required.
For live sharing, use an internet connection and keep the host tab visible.
You can also open https://tripsplit-ride-735b.neighborlypecan8.chatgpt.site/

On a phone, tap View split in the bottom bar to check payments.
Tap Back to expenses to return to the form.

Using the calculator
1. Set the group size, including yourself, and enter a unique name for each person.
2. Enter the full expense, select the payer and choose who shared it.
3. Add more expenses or edit and delete entries as needed.
4. Check Who pays whom and Balances. TripSplit does not transfer money.
5. Invite friends lets others edit the same temporary split. Send the invitation
   only to your group. Anyone with it can see and change the active split.
6. Share summary copies the results for your group. Anything you copy or send
   outside TripSplit will remain wherever you put it.

Session lifetime
The main link always starts empty. Host refresh, closing the host tab or End
split clears the session. Guests may take a short time to disconnect if a
browser closes without sending a final notification. A guest who refreshes
starts empty and can rejoin through the invitation while the host is active.
No trip history, names or bills are written to local storage by this version.
Live connections use direct WebRTC where available. The pairing service
queues encrypted packets during setup and when direct connectivity fails.
Packets are consumed on pickup, expire after 30 seconds and are cleared on
subsequent requests. Session keys live in the open tabs. Keep the host tab
active and visible so the browser does not suspend it.

Source code
The top-level index.html is a standalone copy with the landscape, logos, fonts, styles and scripts
included. To change the project, edit the files in source/public.
For local testing with Node.js 24, open the source folder in VS Code and run
    npm start
Visit http://localhost:3000 in two visible browser windows to test sharing.
    npm test
runs the calculation tests. No npm install is needed. The local Node server
uses an in-memory message queue. A localhost invitation works on the same
computer only. Use the published website for separate phones.
The DM Sans license is included in source/public/OFL.txt.
