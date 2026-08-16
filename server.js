// server.js
// Simple backend that Roblox talks to. Roblox never sees your API key directly —
// it only talks to THIS server, and this server talks to the AI API.
//
// Uses Google's Gemini API (free tier — no credit card required).
// Get a free key at https://aistudio.google.com/apikey

const express = require("express");
const app = express();
app.use(express.json());

const GEMINI_API_KEY = process.env.GEMINI_API_KEY; // set this as an environment variable, never hardcode it
const GEMINI_MODEL = "gemini-2.5-flash-lite"; // most generous free-tier limits (1,000 requests/day)
const NPC_PERSONALITY = "You are a friendly, slightly sarcastic blacksmith NPC in a fantasy Roblox game. Keep replies short (1-3 sentences), in character, and appropriate for all ages.";

// Simple in-memory store so each player keeps their own short conversation history
// (resets if the server restarts — fine for a first version)
const playerConversations = {};

app.post("/chat", async (req, res) => {
  try {
    const { playerId, message } = req.body;

    if (!playerId || !message) {
      return res.status(400).json({ error: "playerId and message are required" });
    }

    // basic length guard so people can't send huge payloads
    if (message.length > 300) {
      return res.status(400).json({ error: "message too long" });
    }

    if (!playerConversations[playerId]) {
      playerConversations[playerId] = [];
    }

    const history = playerConversations[playerId];
    history.push({ role: "user", parts: [{ text: message }] });

    // keep only the last few turns so it doesn't balloon (and stays within free-tier token limits)
    const trimmedHistory = history.slice(-10);

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": GEMINI_API_KEY,
        },
        body: JSON.stringify({
          contents: trimmedHistory,
          systemInstruction: { parts: [{ text: NPC_PERSONALITY }] },
          generationConfig: { maxOutputTokens: 150 },
        }),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini API error:", data);
      return res.status(500).json({ error: "AI request failed" });
    }

    const reply = data.candidates?.[0]?.content?.parts?.[0]?.text || "...";

    history.push({ role: "model", parts: [{ text: reply }] });

    res.json({ reply });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "server error" });
  }
});

app.get("/", (req, res) => res.send("Roblox AI NPC backend is running."));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
