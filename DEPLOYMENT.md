# Serena Agent - Deployment Guide

Serena is a Node.js agent that scans Slack and OneNote daily for action items and automatically adds them to Todoist.

## What You Have

- **serena-agent.js** - Main agent logic
- **package.json** - Dependencies
- **.env.example** - Environment variables template

## Setup Instructions

### 1. Prepare Your Credentials

You already have:
- ✅ Todoist API token: `899b72eec5b1857322654aa0fd480737932aa1fe`
- ✅ OneNote Client ID: `a8fa8f06-17c0-4859-b060-f16a20ae770e`
- ✅ OneNote Client Secret: `eb2e64c4-2cef-4a61-9bbd-1a2e1b77c06e`
- ✅ OneNote Tenant ID: `8101c7c9-d13e-4d0f-a706-37e4f09790b7`

You still need:
- **Slack Bot Token** - Instructions below

#### Getting a Slack Bot Token

1. Go to https://api.slack.com/apps
2. Click "Create New App" → "From scratch"
3. Name it "Serena" and select your workspace
4. Go to "OAuth & Permissions" in the left menu
5. Under "Scopes" → "Bot Token Scopes", add:
   - `channels:history` (read channel messages)
   - `groups:history` (read private channel messages)
   - `im:history` (read direct messages)
   - `reactions:read` (read message reactions)
   - `users:read` (read user information)
   - `conversations:list` (list all channels)
6. Scroll up and click "Install to Workspace"
7. Copy the "Bot User OAuth Token" (starts with `xoxb-`)
8. This is your `SLACK_TOKEN`

### 2. Deploy to Render (Recommended for Beginners)

**Step 1: Create a GitHub Repository**
1. Go to https://github.com/new
2. Create a new repository called `serena-agent`
3. Upload these files:
   - serena-agent.js
   - package.json
   - .env.example (rename to .env with actual values)

**Step 2: Deploy on Render**
1. Go to https://render.com and sign up
2. Click "New +" → "Web Service"
3. Connect your GitHub repository
4. Configure:
   - **Name**: serena-agent
   - **Runtime**: Node
   - **Build Command**: `npm install`
   - **Start Command**: `node serena-agent.js`
5. Add Environment Variables (click "Advanced"):
   - `SLACK_TOKEN`: xoxb-... (your Slack bot token from above)
   - `ONENOTE_CLIENT_ID`: a8fa8f06-17c0-4859-b060-f16a20ae770e
   - `ONENOTE_CLIENT_SECRET`: eb2e64c4-2cef-4a61-9bbd-1a2e1b77c06e
   - `ONENOTE_TENANT_ID`: 8101c7c9-d13e-4d0f-a706-37e4f09790b7
   - `TODOIST_TOKEN`: 899b72eec5b1857322654aa0fd480737932aa1fe
   - `TZ`: America/New_York (or your timezone)
6. Deploy!

**Step 3: Verify It's Running**
- Check Render dashboard - you should see logs every day at 9 AM
- Serena will scan Slack + OneNote and add todos to Todoist

### 3. Alternative: Deploy to Railway, Heroku, or Vercel

All follow similar steps - sign up, connect GitHub, add environment variables, and deploy.

## Troubleshooting

**Serena not running at 9 AM?**
- Check the `TZ` environment variable matches your timezone
- View logs in your hosting provider's dashboard

**Not finding todos?**
- Make sure Slack MCP is properly configured
- Verify OneNote notebook access via Microsoft Graph
- Check that action keywords are being detected

**Todoist not updating?**
- Verify the API token is correct
- Check Todoist inbox for manually added todos
- Look at error logs in your provider's dashboard

## Future Improvements

- [ ] Add more Slack pattern detection
- [ ] Filter by specific channels/sections
- [ ] Set due dates for todos
- [ ] Add priority levels
- [ ] Create custom labels from source

---

**Questions?** Feel free to reach out!
