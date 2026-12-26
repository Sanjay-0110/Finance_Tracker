# Connect your Google Drive

The app works without this, but entries stay on one device. After this setup, your phone and laptop share one Google Sheet in your Drive.

It is free, and you do it once. Google sometimes renames these menus, so look for the closest match.

## 1. Create a project

1. Open <https://console.cloud.google.com/> and sign in with the Google account whose Drive you want to use.
2. Open the project menu at the top, choose **New project**, name it `Finance tracker`, and create it.
3. Make sure that project is selected at the top of the page.

## 2. Turn on the two services

In **APIs & Services > Library**, search for each of these and press **Enable**:

- Google Drive API
- Google Sheets API

## 3. Set up the sign-in screen

1. Open **Google Auth Platform** (older menus call it **OAuth consent screen**) and press **Get started**.
2. App name: `Finance tracker`. Use your own email for both email boxes.
3. Audience: **External**.
4. Under **Data access**, add the scope `https://www.googleapis.com/auth/drive.file`. This lets the app see only the Sheet it creates, and nothing else in your Drive.
5. Under **Audience**, add your own email as a **test user**.

## 4. Create the client ID

1. Open **Clients > Create client** and choose **Web application**.
2. Under **Authorised JavaScript origins**, add both `http://localhost:5173` and `https://sanjay-0110.github.io`, with nothing after them.
3. Leave the redirect list empty, then create it.
4. Copy the **Client ID**, which ends in `.apps.googleusercontent.com`. You do not need the client secret, so never put it in this project.

## 5. Give the client ID to the app

1. In the project folder, copy `.env.example` to a new file called `.env.local`.
2. Paste the client ID after `VITE_GOOGLE_CLIENT_ID=`.
3. Stop the app and start it again with `npm run dev`.
4. Run `npm run publish-app` so the online app gets the client ID too. It becomes part of the public app, which is normal: a client ID is not a password.
5. In the app, open **Settings** and press **Connect Google Drive**. Tick the Drive box if Google asks.

Do step 5 on each device. A Sheet called **Finance tracker** appears in your Drive.

## Good to know

- Google sign-ins last about an hour. When yours ends, the app shows **Reconnect Google**. Tap it to sync again. Entries you add in the meantime are saved on the device and sent afterwards.
- You can edit amounts and notes in the Sheet. Keep the column headings, and leave the **ID** and **Edited** columns alone. To delete an entry, use the app, because a row deleted in the Sheet comes back from your devices.
- **Disconnect** in Settings stops syncing on that device only. To remove the app's access everywhere, use <https://myaccount.google.com/connections>.
