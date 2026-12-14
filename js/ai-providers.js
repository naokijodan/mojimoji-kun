// AI Provider integrations for article generation

class AIProviders {
  constructor() {
    this.providers = {
      openai: {
        name: 'OpenAI',
        url: 'https://api.openai.com/v1/chat/completions',
        model: 'gpt-6-luna'
      },
      claude: {
        name: 'Claude',
        url: 'https://api.anthropic.com/v1/messages',
        model: 'claude-opus-5-5'
      },
      gemini: {
        name: 'Gemini',
        urlTemplate: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent',
        model: 'gemini-3.8-flash'
      }
    };
  }

  // Generate article using selected provider
  async generateArticle(provider, apiKey, prompt, transcript, onProgress = null) {
    if (!apiKey) {
      throw new Error(`${this.providers[provider].name}のAPIキーが設定されていません`);
    }

    const fullPrompt = prompt + transcript;

    if (onProgress) onProgress(50, '記事を生成中...');

    switch (provider) {
      case 'openai':
        return await this.generateWithOpenAI(apiKey, fullPrompt, onProgress);
      case 'claude':
        return await this.generateWithClaude(apiKey, fullPrompt, onProgress);
      case 'gemini':
        return await this.generateWithGemini(apiKey, fullPrompt, onProgress);
      default:
        throw new Error('不明なAIプロバイダーです');
    }
  }

  // OpenAI GPT
  async generateWithOpenAI(apiKey, prompt, onProgress) {
    const config = this.providers.openai;

    try {
      const response = await fetch(config.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: config.model,
          messages: [
            {
              role: 'system',
              content: 'あなたは優秀なライターです。与えられた文字起こしを元に、読みやすく構成された記事をHTMLで作成します。'
            },
            {
              role: 'user',
              content: prompt
            }
          ],
          max_completion_tokens: 4096,
          reasoning_effort: 'none',
          temperature: 0.7
        })
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error?.message || `OpenAI APIエラー: ${response.status}`);
      }

      if (onProgress) onProgress(90, '完了...');

      const data = await response.json();
      return data.choices[0].message.content;
    } catch (error) {
      console.error('OpenAI error:', error);
      throw error;
    }
  }

  // Anthropic Claude
  async generateWithClaude(apiKey, prompt, onProgress) {
    const config = this.providers.claude;

    try {
      const response = await fetch(config.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true'
        },
        body: JSON.stringify({
          model: config.model,
          max_tokens: 16000,
          output_config: { effort: 'low' },
          messages: [
            {
              role: 'user',
              content: prompt
            }
          ],
          system: 'あなたは優秀なライターです。与えられた文字起こしを元に、読みやすく構成された記事をHTMLで作成します。'
        })
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error?.message || `Claude APIエラー: ${response.status}`);
      }

      if (onProgress) onProgress(90, '完了...');

      const data = await response.json();
      if (data.stop_reason === 'refusal') {
        throw new Error('Claudeがこのリクエストへの回答を拒否しました。内容を変えて再度お試しください');
      }
      const text = (data.content || [])
        .filter(block => block && block.type === 'text' && typeof block.text === 'string')
        .map(block => block.text)
        .join('');
      if (!text) {
        if (data.stop_reason === 'max_tokens') {
          throw new Error('Claudeの回答が最大トークン数に達し、本文が生成されませんでした。文字起こしを短くして再度お試しください');
        }
        throw new Error('Claudeの応答に本文が含まれていませんでした');
      }
      return text;
    } catch (error) {
      console.error('Claude error:', error);
      throw error;
    }
  }

  // Google Gemini
  async generateWithGemini(apiKey, prompt, onProgress) {
    const config = this.providers.gemini;
    const url = config.urlTemplate;

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `あなたは優秀なライターです。与えられた文字起こしを元に、読みやすく構成された記事をHTMLで作成します。\n\n${prompt}`
                }
              ]
            }
          ],
          generationConfig: {
            maxOutputTokens: 16000
          }
        })
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error?.message || `Gemini APIエラー: ${response.status}`);
      }

      if (onProgress) onProgress(90, '完了...');

      const data = await response.json();
      const candidate = data.candidates && data.candidates[0];
      const parts = (candidate && candidate.content && candidate.content.parts) || [];
      const text = parts
        .filter(part => part && typeof part.text === 'string' && part.thought !== true)
        .map(part => part.text)
        .join('');
      if (!text) {
        if (candidate && candidate.finishReason === 'MAX_TOKENS') {
          throw new Error('Geminiの回答が最大トークン数に達し、本文が生成されませんでした。文字起こしを短くして再度お試しください');
        }
        throw new Error('Geminiの応答に本文が含まれていませんでした');
      }
      return text;
    } catch (error) {
      console.error('Gemini error:', error);
      throw error;
    }
  }

  // Get provider info
  getProviderInfo(provider) {
    return this.providers[provider] || null;
  }

  // Check if API key is valid format
  validateApiKey(provider, key) {
    if (!key || key.trim() === '') {
      return false;
    }

    switch (provider) {
      case 'openai':
        return key.startsWith('sk-');
      case 'claude':
        return key.startsWith('sk-ant-');
      case 'gemini':
        return key.startsWith('AIza');
      default:
        return true;
    }
  }
}

// Export singleton instance
const aiProviders = new AIProviders();
