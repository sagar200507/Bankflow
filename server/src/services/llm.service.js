/**
 * ═══════════════════════════════════════════════════════════════
 *  LLM Service
 * ═══════════════════════════════════════════════════════════════
 *
 * Integrates with Google Gemini API to generate natural language
 * explanations based on deterministic fraud context.
 * ═══════════════════════════════════════════════════════════════
 */
const { GoogleGenerativeAI } = require('@google/generative-ai');
const { FRAUD_EXPLANATION_SYSTEM_PROMPT, FRAUD_FOLLOWUP_SYSTEM_PROMPT } = require('../utils/prompts');
const logger = require('../utils/logger');

// We do not fail on startup if key is missing, only when the feature is used
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || 'MISSING_KEY');
const MODEL = 'gemini-3.5-flash';
const FALLBACK_MODELS = [MODEL, 'gemini-3.5-flash-lite', 'gemini-flash-latest', 'gemini-2.5-flash'];
const TRANSIENT_STATUS_CODES = new Set([404, 429, 503]);

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isTransientError = (error) =>
  TRANSIENT_STATUS_CODES.has(error?.status) ||
  /\b(404|429|503)\b/.test(error?.message || '');

const LLMService = {
  /**
   * Call Gemini with automatic model fallback on transient 429/503 errors.
   */
  async _generateWithFallback({ systemInstruction, contents, generationConfig }) {
    let lastError;

    for (let i = 0; i < FALLBACK_MODELS.length; i++) {
      const modelName = FALLBACK_MODELS[i];
      try {
        const model = genAI.getGenerativeModel({
          model: modelName,
          systemInstruction,
        });
        const result = await model.generateContent({ contents, generationConfig });
        return result.response.text();
      } catch (error) {
        lastError = error;
        const hasMoreModels = i < FALLBACK_MODELS.length - 1;
        if (!hasMoreModels || !isTransientError(error)) {
          throw error;
        }
        logger.warn(`Gemini model ${modelName} returned transient error (${error.status || error.message}); falling back to ${FALLBACK_MODELS[i + 1]}`);
        await delay(400);
      }
    }

    throw lastError;
  },

  /**
   * Generate an initial explanation for a flagged transaction.
   * 
   * @param {object} context - Deterministic JSON context from retrieval layer
   * @returns {string} Markdown explanation
   */
  async generateExplanation(context) {
    if (!process.env.GEMINI_API_KEY) {
      logger.warn('GEMINI_API_KEY is missing. Using graceful fallback.');
      return this._buildFallbackExplanation(context);
    }

    try {
      const prompt = `Explain why this transaction was flagged based ONLY on this context:\n\n${JSON.stringify(context, null, 2)}`;

      return await this._generateWithFallback({
        systemInstruction: FRAUD_EXPLANATION_SYSTEM_PROMPT,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 1500,
        },
      });
    } catch (error) {
      logger.error('LLM API Error during generateExplanation', { 
        message: error.message,
        status: error.status,
        statusText: error.statusText,
        errorDetails: error.errorDetails || error
      });
      // Graceful degradation
      return this._buildFallbackExplanation(context);
    }
  },

  /**
   * Generate an answer to a follow-up question.
   * 
   * @param {object} context - Deterministic JSON context from retrieval layer
   * @param {Array} previousTurns - Array of { question, answer } objects
   * @param {string} newQuestion - The user's new question
   * @returns {string} Markdown answer
   */
  async generateFollowUp(context, previousTurns, newQuestion) {
    if (!process.env.GEMINI_API_KEY) {
      logger.warn('GEMINI_API_KEY is missing during follow-up. Using graceful fallback.');
      return this._buildFallbackFollowUp();
    }

    try {
      const contents = [
        {
          role: 'user',
          parts: [{ text: `Here is the transaction context:\n\n${JSON.stringify(context, null, 2)}` }]
        },
        {
          role: 'model',
          parts: [{ text: 'Understood. I will strictly use this context to answer follow-up questions.' }]
        }
      ];

      // Append historical turns
      for (const turn of previousTurns) {
        contents.push({ role: 'user', parts: [{ text: turn.question }] });
        contents.push({ role: 'model', parts: [{ text: turn.answer }] });
      }

      // Append new question
      contents.push({ role: 'user', parts: [{ text: newQuestion }] });

      return await this._generateWithFallback({
        systemInstruction: FRAUD_FOLLOWUP_SYSTEM_PROMPT,
        contents,
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 1200,
        },
      });
    } catch (error) {
      logger.error('LLM API Error during generateFollowUp', { 
        message: error.message,
        status: error.status,
        statusText: error.statusText,
        errorDetails: error.errorDetails || error
      });
      return this._buildFallbackFollowUp();
    }
  },

  /**
   * Graceful fallback if the LLM is unreachable or unconfigured.
   * Constructs a hardcoded string based on the primary flag type.
   */
  _buildFallbackExplanation(context) {
    if (!context || !context.triggered_rules || context.triggered_rules.length === 0) {
      return "This transaction was flagged by our automated security systems for manual review.";
    }

    const rules = context.triggered_rules.map(r => r.rule_name).join(', ');
    return `⚠️ **Automated Security Flag**\n\nThis transaction was flagged by our deterministic security engine for manual review.\n\n**Triggered Rules:** ${rules}\n\n*(Note: Detailed AI explanations are currently unavailable. Please check the raw signals above or contact support.)*`;
  },

  /**
   * Graceful fallback for follow-up questions if the LLM is unreachable.
   */
  _buildFallbackFollowUp() {
    return `⚠️ **AI Assistant Offline**\n\nI'm currently unable to process follow-up questions due to a missing API key or network error.\n\n*(Note: Please check your configuration or try again later.)*`;
  }
};

module.exports = { LLMService, MODEL };
