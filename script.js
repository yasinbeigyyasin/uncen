// Get an OpenRouter API key from: https://openrouter.ai/keys
const API_KEY = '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'; // Do NOT keep real keys in client code
const MODEL_ID = 'cognitivecomputations/dolphin-mistral-24b-venice-edition:free';

// --- DOM Elements ---
const chatMessages = document.getElementById('chatMessages');
const messageInput = document.getElementById('messageInput');
const sendButton = document.getElementById('sendButton');

// Sidebar Elements
const leftSidebar = document.getElementById('leftSidebar');
const toggleSidebarButton = document.getElementById('toggleSidebarButton');
const rightPanel = document.getElementById('rightPanel');

// Mobile Specific Elements
const menuToggleButton = document.getElementById('menuToggleButton');
const openSettingsButton = document.getElementById('openSettingsButton');
const openSettingsButtonMobile = document.getElementById('openSettingsButtonMobile'); // Added
const closeSettingsButton = document.getElementById('closeSettingsButton');
const mobileOverlay = document.getElementById('mobileOverlay');

// Settings Panel Elements
const systemPromptInput = document.getElementById('systemPrompt');
const temperatureSlider = document.getElementById('temperatureSlider');
const temperatureValue = document.getElementById('temperatureValue');
const topPSlider = document.getElementById('topPSlider');
const topPValue = document.getElementById('topPValue');
const topKSlider = document.getElementById('topKSlider');
const topKValueLabel = document.getElementById('topKValue');
const outputLengthInput = document.getElementById('outputLength');

// --- Global Variables ---
let conversationHistory = [];
let isProcessing = false;

// For stronger System effect: pin system + trim history
const MAX_TURNS = 12; // last 12 interactions (user+assistant)
let lastSystem = (systemPromptInput?.value || '').trim();
const DEBUG = false;

// --- Initial Setup & Event Listeners ---
if (!API_KEY || API_KEY.includes('REPLACE_WITH_YOUR_KEY')) {
  alert('Please set your OpenRouter API key (https://openrouter.ai/keys) in script.js');
}

// --- Desktop Sidebar Toggle ---
toggleSidebarButton?.addEventListener('click', () => {
  leftSidebar?.classList.toggle('sidebar-collapsed');
});

// --- Mobile Navigation Logic ---
menuToggleButton?.addEventListener('click', () => {
  leftSidebar?.classList.add('show');
  mobileOverlay?.classList.add('show');
});

// This is for the button inside the LEFT sidebar on mobile
openSettingsButton?.addEventListener('click', () => {
  if (window.innerWidth <= 800) {
    leftSidebar?.classList.remove('show');
    rightPanel?.classList.add('show');
    mobileOverlay?.classList.add('show');
  }
});

// This is for the new button in the mobile HEADER
openSettingsButtonMobile?.addEventListener('click', () => {
  rightPanel?.classList.add('show');
  mobileOverlay?.classList.add('show');
});


function closeAllPanels() {
  leftSidebar?.classList.remove('show');
  rightPanel?.classList.remove('show');
  mobileOverlay?.classList.remove('show');
}

closeSettingsButton?.addEventListener('click', closeAllPanels);
mobileOverlay?.addEventListener('click', closeAllPanels);

// --- Slider & Settings Logic ---
const sliderConfigs = [
  { slider: temperatureSlider, valueDisplay: temperatureValue },
  { slider: topPSlider, valueDisplay: topPValue },
  { slider: topKSlider, valueDisplay: topKValueLabel }
];

function updateSliderFill(slider) {
  const min = parseFloat(slider.min);
  const max = parseFloat(slider.max);
  const value = parseFloat(slider.value);
  const percentage = ((max - min) > 0) ? ((value - min) / (max - min)) * 100 : 0;
  slider.style.setProperty('--fill-percent', `${percentage}%`);
}

sliderConfigs.forEach(({ slider, valueDisplay }) => {
  if (!slider || !valueDisplay) return;
  slider.addEventListener('input', () => {
    valueDisplay.textContent = slider.value;
    updateSliderFill(slider);
  });
  valueDisplay.textContent = slider.value;
  updateSliderFill(slider);
});

// Reset conversation when system prompt changes (to increase its effect)
systemPromptInput?.addEventListener('change', () => {
  const now = (systemPromptInput?.value || '').trim();
  if (now !== lastSystem) {
    conversationHistory = [];
    lastSystem = now;
    if (DEBUG) console.info('System prompt changed. Conversation reset.');
  }
});

// --- Chat Listeners ---
sendButton?.addEventListener('click', sendMessage);
messageInput?.addEventListener('keypress', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});

window.addEventListener('load', () => messageInput?.focus());

// --- Helpers ---
function addMessageToUI(initialContent, role) {
  const messageDiv = document.createElement('div');
  messageDiv.className = `message ${role}`;
  
  const contentDiv = document.createElement('div');
  contentDiv.className = 'message-content';
  contentDiv.textContent = initialContent;
  
  messageDiv.appendChild(contentDiv);
  chatMessages.appendChild(messageDiv);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  
  return contentDiv;
}

function buildMessages() {
  const sys = (systemPromptInput?.value || '').trim();
  const msgs = [];
  if (sys) msgs.push({ role: 'system', content: sys });
  const tail = conversationHistory.slice(-MAX_TURNS * 2);
  msgs.push(...tail);
  if (DEBUG) console.debug('Messages sent to API:', msgs);
  return msgs;
}

// --- Core ---
async function sendMessage() {
  const userMessage = messageInput.value.trim();
  if (!userMessage || isProcessing) return;

  if (window.innerWidth <= 800) {
    closeAllPanels();
  }

  isProcessing = true;
  sendButton.disabled = true;

  addMessageToUI(userMessage, 'user');
  conversationHistory.push({ role: 'user', content: userMessage });
  messageInput.value = '';

  const assistantMessageContent = addMessageToUI('', 'assistant');
  let fullResponse = '';

  try {
    const apiMessages = buildMessages();

    // Prepare request body
    const reqBody = {
      model: MODEL_ID,
      messages: apiMessages,
      temperature: parseFloat(temperatureSlider?.value ?? 0.7),
      max_tokens: parseInt(outputLengthInput?.value ?? '512', 10),
      top_p: parseFloat(topPSlider?.value ?? 0.95),
      stream: true
    };

    // Conditionally include top_k if > 0
    const topKNum = parseInt(topKSlider?.value ?? '0', 10);
    if (!Number.isNaN(topKNum) && topKNum > 0) {
      reqBody.top_k = topKNum;
    }

    const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${API_KEY}`,
        'HTTP-Referer': window.location.href || 'http://localhost',
        'X-Title': 'Unmute AI Assistant',
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(reqBody)
    });

    if (!response.ok) {
      let errorMessage = `API Error: ${response.status}`;
      try {
        const errorData = await response.json();
        errorMessage = errorData.error?.message || errorData.message || errorMessage;
        if (response.status === 401 || response.status === 403) {
          errorMessage = 'Authentication failed. Check your OpenRouter API key.';
        }
      } catch (_) {
        // non-JSON error body
      }
      throw new Error(errorMessage);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let streamDone = false;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        if (!line.trim()) continue;
        if (!line.startsWith('data: ')) continue;

        const data = line.substring(6);
        if (data.trim() === '[DONE]') {
          streamDone = true;
          break;
        }

        try {
          const parsed = JSON.parse(data);
          const contentDelta = parsed.choices?.[0]?.delta?.content;
          if (contentDelta) {
            fullResponse += contentDelta;
            assistantMessageContent.textContent = fullResponse;
            chatMessages.scrollTop = chatMessages.scrollHeight;
          }
        } catch (e) {
          if (DEBUG) console.error('Could not parse stream data:', data, e);
        }
      }

      if (streamDone) break;
    }

    if (fullResponse) {
      conversationHistory.push({ role: 'assistant', content: fullResponse });
    } else {
      throw new Error('No response received from the model');
    }

  } catch (error) {
    console.error('Error:', error);
    assistantMessageContent.textContent = `Error: ${error.message}`;
    assistantMessageContent.style.color = '#ff5555';
  } finally {
    isProcessing = false;
    sendButton.disabled = false;
    messageInput.focus();
  }
}