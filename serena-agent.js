require('dotenv').config();
const axios = require('axios');
const cron = require('node-cron'); 
const http = require('http');

const SLACK_TOKEN = process.env.SLACK_TOKEN;
const ONENOTE_CLIENT_ID = process.env.ONENOTE_CLIENT_ID;
const ONENOTE_CLIENT_SECRET = process.env.ONENOTE_CLIENT_SECRET;
const ONENOTE_TENANT_ID = process.env.ONENOTE_TENANT_ID;
const TODOIST_TOKEN = process.env.TODOIST_TOKEN;

let accessToken = null;
let tokenExpiry = null;

async function getAccessToken() {
  if (accessToken && tokenExpiry > Date.now()) {
    return accessToken;
  }

  try {
    const response = await axios.post(
      `https://login.microsoftonline.com/${ONENOTE_TENANT_ID}/oauth2/v2.0/token`,
      new URLSearchParams({
        client_id: ONENOTE_CLIENT_ID,
        client_secret: ONENOTE_CLIENT_SECRET,
        scope: 'https://graph.microsoft.com/.default',
        grant_type: 'client_credentials',
      })
    );

    accessToken = response.data.access_token;
    tokenExpiry = Date.now() + (response.data.expires_in * 1000);
    return accessToken;
  } catch (error) {
    console.error('Error getting access token:', error.message);
    throw error;
  }
}

async function getSlackChannels() {
  try {
    const response = await axios.get(
      'https://slack.com/api/conversations.list?exclude_archived=true&limit=100',
      { headers: { Authorization: `Bearer ${SLACK_TOKEN}` } }
    );
    return response.data.channels || [];
  } catch (error) {
    console.error('Error fetching Slack channels:', error.message);
    return [];
  }
}

async function getSlackMessagesFromChannel(channelId) {
  try {
    const oneDayAgo = Math.floor(Date.now() / 1000) - 86400;
    const response = await axios.get(
      `https://slack.com/api/conversations.history?channel=${channelId}&oldest=${oneDayAgo}`,
      { headers: { Authorization: `Bearer ${SLACK_TOKEN}` } }
    );
    return response.data.messages || [];
  } catch (error) {
    console.error(`Error fetching messages from ${channelId}:`, error.message);
    return [];
  }
}

async function getUserInfo(userId) {
  try {
    const response = await axios.get(
      `https://slack.com/api/users.info?user=${userId}`,
      { headers: { Authorization: `Bearer ${SLACK_TOKEN}` } }
    );
    return response.data.user?.real_name || userId;
  } catch (error) {
    return userId;
  }
}

function extractActionItems(messages, channelName) {
  const actionKeywords = ['can you', 'can we', 'i will do', 'please', 'need you to', 'action item', 'todo', 'to-do', 'assigned to me'];
  const items = [];

  messages.forEach((msg) => {
    const text = msg.text?.toLowerCase() || '';
    const hasActionKeyword = actionKeywords.some((keyword) => text.includes(keyword));

    if (hasActionKeyword && msg.text) {
      items.push({
        title: msg.text.substring(0, 100),
        description: `From Slack #${channelName} - ${msg.user || 'Unknown'}: ${msg.text}`,
        source: 'Slack',
        from: msg.user || 'Unknown',
      });
    }
  });

  return items;
}

function extractReactionItems(messages, channelName) {
  const targetEmojis = ['clipboard', 'checkmark', 'white_check_mark', 'ballot_box_with_check'];
  const items = [];

  messages.forEach((msg) => {
    if (msg.reactions) {
      const hasTargetReaction = msg.reactions.some((r) => targetEmojis.includes(r.name));
      if (hasTargetReaction && msg.text) {
        items.push({
          title: msg.text.substring(0, 100),
          description: `From Slack #${channelName} (marked with reaction) - ${msg.user || 'Unknown'}: ${msg.text}`,
          source: 'Slack',
          from: msg.user || 'Unknown',
        });
      }
    }
  });

  return items;
}

async function getOneNotePages() {
  const token = await getAccessToken();
  try {
    const response = await axios.get(
      'https://graph.microsoft.com/v1.0/me/onenote/pages?$top=100&$orderby=createdDateTime desc',
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data.value || [];
  } catch (error) {
    console.error('Error fetching OneNote pages:', error.message);
    return [];
  }
}

async function getOneNotePageContent(pageId) {
  const token = await getAccessToken();
  try {
    const response = await axios.get(
      `https://graph.microsoft.com/v1.0/me/onenote/pages/${pageId}/content`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    return response.data;
  } catch (error) {
    console.error('Error fetching OneNote page content:', error.message);
    return null;
  }
}

function extractNextSteps(html) {
  const nextStepsMatch = html.match(/next steps([\s\S]*?)(?=<h\d|<div|<p>|$)/i);
  if (!nextStepsMatch) return [];

  const content = nextStepsMatch[1];
  const items = [];
  const listItems = content.match(/<li[^>]*>(.*?)<\/li>/gi) || [];

  listItems.forEach((item) => {
    const text = item.replace(/<[^>]*>/g, '').trim();
    if (text && text.length > 0) {
      items.push({
        title: text.substring(0, 100),
        description: `From OneNote - Next Steps: ${text}`,
        source: 'OneNote',
        from: 'OneNote',
      });
    }
  });

  return items;
}

async function getExistingTodos() {
  try {
    const response = await axios.get('https://api.todoist.com/rest/v2/tasks', {
      headers: { Authorization: `Bearer ${TODOIST_TOKEN}` },
    });
    return response.data || [];
  } catch (error) {
    console.error('Error fetching existing todos:', error.message);
    return [];
  }
}

function isDuplicate(newTodo, existingTodos) {
  const newTitle = newTodo.title.toLowerCase().trim();
  return existingTodos.some((existing) => {
    const existingContent = existing.content.toLowerCase().trim();
    return existingContent.includes(newTitle) || newTitle.includes(existingContent);
  });
}

async function addTodoToTodoist(todo) {
  try {
    const response = await axios.post(
      'https://api.todoist.com/rest/v2/tasks',
      {
        content: todo.title,
        description: todo.description,
      },
      { headers: { Authorization: `Bearer ${TODOIST_TOKEN}` } }
    );
    console.log(`✅ Added: ${todo.title}`);
    return response.data;
  } catch (error) {
    console.error(`❌ Error adding todo "${todo.title}":`, error.message);
    return null;
  }
}

async function runSerena() {
  console.log('\n🤖 Serena is running at', new Date().toISOString());

  let allTodos = [];

  // Scan Slack
  console.log('📱 Scanning Slack...');
  const channels = await getSlackChannels();
  for (const channel of channels) {
    const messages = await getSlackMessagesFromChannel(channel.id);
    allTodos = allTodos.concat(extractActionItems(messages, channel.name));
    allTodos = allTodos.concat(extractReactionItems(messages, channel.name));
  }

  // Scan OneNote
  console.log('📓 Scanning OneNote...');
  const pages = await getOneNotePages();
  for (const page of pages) {
    const content = await getOneNotePageContent(page.id);
    if (content) {
      allTodos = allTodos.concat(extractNextSteps(content));
    }
  }

  // Add to Todoist
  if (allTodos.length > 0) {
    console.log(`📌 Found ${allTodos.length} potential todos. Checking for duplicates...`);
    const existingTodos = await getExistingTodos();

    let added = 0;
    for (const todo of allTodos) {
      if (!isDuplicate(todo, existingTodos)) {
        await addTodoToTodoist(todo);
        added++;
      }
    }
    console.log(`✅ Serena completed! Added ${added} new todos to Todoist.\n`);
  } else {
    console.log('ℹ️ No new todos found.\n');
  }
}

// Schedule to run at 9 AM daily
cron.schedule('0 9 * * *', () => {
  runSerena();
});

// Also run on startup for testing
// HTTP server to keep Render alive
const PORT = process.env.PORT || 3000;
http.createServer((req, res) => {
  res.writeHead(200);
  res.end('🤖 Serena is running!\n');
}).listen(PORT, () => {
  console.log(`✅ Server listening on port ${PORT}`);
});
console.log('🤖 Serena is active and will run at 9 AM daily (timezone: ' + process.env.TZ + ')');
