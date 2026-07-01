const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent";

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return json(405, { error: "Method not allowed" });
  }

  try {
    const payload = JSON.parse(event.body || "{}");
    const prompt = buildPrompt(payload);
    const brief = await generateBrief(prompt);
    return json(200, { brief });
  } catch (error) {
    return json(200, { brief: "", warning: error.message });
  }
};

function buildPrompt({ metrics, patients }) {
  return `You are Ava, an experienced healthcare operations manager. Write one concise morning executive brief, 65 words max, for a clinic operations manager. Do not mention diagnosis advice or treatment. Focus on work Ava completed and today's operational action plan.

Metrics: ${JSON.stringify(metrics)}
Top patients: ${JSON.stringify(patients)}`;
}

async function generateBrief(prompt) {
  if (!process.env.GEMINI_API_KEY) {
    return "";
  }

  const response = await fetch(`${GEMINI_URL}?key=${process.env.GEMINI_API_KEY}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
  });
  const data = await response.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
}

function json(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  };
}
