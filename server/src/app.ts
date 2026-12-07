import express from 'express'
import 'express-async-errors'
import cors from 'cors'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import { env, validateEnv } from './config/env'
import { connectDB } from './config/db'
import { errorHandler } from './middleware/errorHandler'
import { apiLimiter } from './middleware/rateLimiter'
import authRoutes from './routes/authRoutes'
import uploadRoutes from './routes/uploadRoutes'
import adminRoutes from './routes/adminRoutes'

validateEnv()

const app = express()

// Vercel sits behind a proxy; needed for correct client IPs and rate limiting
app.set('trust proxy', 1)

app.use(helmet())
app.use(cors({
  origin: env.CLIENT_URL,
  credentials: true,
}))
app.use(express.json({ limit: '1mb' }))
app.use(express.urlencoded({ extended: true }))
app.use(cookieParser())
app.use(apiLimiter)

app.get('/health', (_req, res) => res.json({ success: true, status: 'ok' }))

app.get('/health/db', async (_req, res) => {
  try {
    await connectDB()
    res.json({ success: true, db: 'connected' })
  } catch (e: any) {
    res.status(500).json({ success: false, error: e?.message || String(e) })
  }
})

// Ensure the database is connected before handling API requests (serverless-safe)
let dbReady: Promise<void> | null = null
app.use('/api', async (_req, _res, next) => {
  try {
    if (!dbReady) {
      dbReady = connectDB().catch((e) => {
        dbReady = null
        throw e
      })
    }
    await dbReady
    next()
  } catch (e) {
    next(e)
  }
})

app.use('/api/admin', authRoutes) // /api/admin/login etc? Wait paths

// Fix routing: auth at /api/admin, uploads at /api/uploads, admin files at /api/admin
app.use('/api/uploads', uploadRoutes)

// remount auth correctly: /api/admin/login, /api/admin/logout, /api/admin/me
// already above under /api/admin? authRoutes defines /login /logout /me -> /api/admin/login OK
// admin dashboard/files need /api/admin prefix too
app.use('/api/admin', adminRoutes)

app.use(errorHandler)

import { seedAdmin } from './utils/seed'

async function start() {
  await connectDB()
  await seedAdmin()
  if (!process.env.VERCEL) {
    app.listen(env.PORT, () => console.log(`Server running on port ${env.PORT}`))
  }
}

if (!process.env.VERCEL) {
  start().catch((e) => { console.error(e); process.exit(1) })
} else {
  // In serverless environment, connect lazily on first request
  connectDB().then(() => seedAdmin()).catch((e) => console.error(e))
}

export default app