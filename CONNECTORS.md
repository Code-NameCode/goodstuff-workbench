## OAuth connections

Open **Workspace tools → Connections** and select **Sign in via browser** for an OAuth connection. Complete consent in the system browser, then return to Workbench. The card shows the result and offers retry or cancellation when applicable. Use **Configure** when the provider needs a client ID. For a loopback connection, complete sign-in on the computer running Workbench. Pi can search and read supported connected accounts during a task. YouTube Music is available in the Connections panel.

| Connector | Access | OAuth configuration |
| --- | --- | --- |
| GitHub | Search repositories, read README, issues, pull requests and files | Fine-grained personal access token |
| Gmail | Search and read message threads | Google OAuth client |
| Google Drive | Search and read file metadata, text files, Google Docs and Sheets | Google OAuth client |
| Google Calendar | Search and read upcoming primary-calendar events | Google OAuth client |
| YouTube Music | Browse available owned playlists and item metadata, and open playlists in YouTube Music | Google OAuth client in a dedicated Cloud project |
| OneDrive | Search and read file metadata and text files | Microsoft Entra application |
| Canva | Search and read design metadata and open designs | Canva Connect integration |

### GitHub

Select **Connect** and enter a fine-grained personal access token with access to the desired repositories. Grant read permissions for Contents, Issues and Pull requests as needed. The app verifies the token with GitHub and stores it encrypted. The standalone Android app also supports GitHub under **Connectors**, after enabling encrypted connection storage.

GitHub access is read-only in the connector. Existing project Git push operations retain their separate authentication and workflow. See [GitHub token guidance](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens).

### Set up an OAuth application

The provider issues client credentials. Workbench can use provisioned client credentials or credentials entered in **Configure**. Gmail, Drive, and Calendar use the same client configuration with separate consent requests.

The default callback for each OAuth connector is `http://127.0.0.1:4318/api/oauth/callback/<id>`, where the IDs are `gmail`, `gdrive`, `gcalendar`, `ytmusic`, `onedrive` and `canva`. Copy the exact URL shown in the configuration form. Port 4318 is used while connecting.

- Google: create an OAuth client for a desktop app in Google Cloud, enable the Gmail, Drive and Calendar APIs, and configure the consent screen and test users as needed. Restricted scopes and public distribution can require Google verification. See [Google native OAuth](https://developers.google.com/identity/protocols/oauth2/native-app).
- YouTube Music uses the official YouTube Data API with `youtube.readonly`. Enable YouTube Data API v3 in a separate Google Cloud project and use that project’s OAuth client. Disconnect revokes its Google grant, which is why the project must be separate from Gmail, Drive, and Calendar. The API returns playlists owned by the connected account. YouTube Music determines which playlist items can play. [YouTube playlist access](https://developers.google.com/youtube/data/reference/rest/v3/playlists/list), [YouTube Music playlists](https://support.google.com/youtubemusic/answer/7205933)
- Microsoft: register an application in Microsoft Entra with the appropriate account types and a desktop redirect URI. Grant delegated Microsoft Graph Files.Read permission. See [Microsoft desktop registration](https://learn.microsoft.com/en-us/entra/identity-platform/scenario-desktop-app-registration).
- Canva: create a Connect integration, enable design:meta:read and register the redirect URI. Canva requires a confidential client ID and secret. Local redirects are for development and testing. Production deployments need an approved HTTPS callback and an appropriate backend. See [Canva authentication](https://www.canva.dev/docs/apps/rest-apis/authentication/) and [security recommendations](https://www.canva.dev/docs/apps/rest-apis/security-recommendations/).

For an approved HTTPS callback, set `WORKBENCH_OAUTH_BASE` to its origin and route the callback path to the running Workbench server. Do not expose the local server publicly without appropriate authentication and network controls.

Desktop credentials and tokens use OS-backed encryption. A Node-only host requires a base64-encoded 32-byte `WORKBENCH_VAULT_KEY` from a secure secret store. Configuration can also be supplied through `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `CANVA_CLIENT_ID` and `CANVA_CLIENT_SECRET`. Disconnect removes the local token. For providers other than YouTube Music, revoke the grant in the provider account settings if needed.

These connectors are read-only. Standalone browser and Android builds include the GitHub connector. The other connectors currently require the host-backed Connections panel.
