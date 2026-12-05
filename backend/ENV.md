# BriefReady — Environment Variables (`.env.example`)

Copy the template below into `.env` for local development. **Never commit real API keys or database passwords to Git.**

```env
# Server Configuration
NODE_ENV=development
PORT=4000
CORS_ORIGIN=http://localhost:3000
PUBLIC_APP_URL=http://localhost:3000

# Database (PostgreSQL)
DATABASE_URL=postgresql://postgres:your_password_here@localhost:5432/briefready

# Google Gemini API (Paid Tier for Zero-Training Privacy)
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.8-flash
GEMINI_TIMEOUT_MS=15000

# Security & Sessions
SESSION_SECRET=replace_with_64_char_random_hex_string
CLARITY_LINK_TTL_DAYS=7

# Rate Limiting
AUDIT_RATE_LIMIT_MAX=10
AUDIT_RATE_LIMIT_WINDOW_MIN=15
CLARITY_SUBMIT_RATE_LIMIT_MAX=5
CLARITY_SUBMIT_RATE_LIMIT_WINDOW_MIN=10

# Speech-to-Text Fallback (Optional)
MAX_AUDIO_UPLOAD_MB=5
MAX_AUDIO_DURATION_SEC=60
```

## Variable Reference
| Variable | Required | Description |
| :--- | :--- | :--- |
| `DATABASE_URL` | Yes | PostgreSQL connection string (local, Supabase, or Neon) |
| `GEMINI_API_KEY` | Yes | Paid-tier Google Gemini API key |
| `GEMINI_MODEL` | No | Defaults to `gemini-3.8-flash` |
| `CORS_ORIGIN` | Yes | Frontend origin allowed to send credentials/cookies |
| `PUBLIC_APP_URL` | Yes | Base URL used to construct shareable `/c/:token` links |
| `SESSION_SECRET` | Yes | Secret for signing anonymous freelancer session cookies |
