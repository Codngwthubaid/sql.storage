import mongoose from 'mongoose'
import { env } from './env'

export async function connectDB() {
  if (mongoose.connection.readyState === 1) return
  try {
    await mongoose.connect(env.MONGODB_URI, {
      serverSelectionTimeoutMS: 8000,
      connectTimeoutMS: 8000,
    })
    console.log('MongoDB connected')
  } catch (err: any) {
    console.error('MongoDB connection failed:', err?.message || err)
    throw err
  }
}