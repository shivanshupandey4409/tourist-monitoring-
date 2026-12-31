import mongoose from 'mongoose';
import { getJwtSecret } from './jwt.js';
import { initSocket } from '../socket/socket.js';

export const getMongooseOptions = () => ({
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
    maxPoolSize: 10,
    autoIndex: process.env.NODE_ENV !== 'production',
    retryWrites: true
});

const connectWithRetry = async (uri, retries = 5) => {
    for (let attempt = 1; ; attempt++) {
        try {
            return await mongoose.connect(uri, getMongooseOptions());
        } catch (error) {
            if (attempt >= retries) throw error;
            console.error(`MongoDB connection attempt ${attempt} failed: ${error.message}. Retrying in 5s...`);
            await new Promise((resolve) => setTimeout(resolve, 5000));
        }
    }
};

export const initializeServer = async (app) => {
    if (!process.env.MONGO_URI) {
        throw new Error('MONGO_URI is not set. Add it to your .env file.');
    }
    getJwtSecret(); // fail fast in production if the secret is missing

    await connectWithRetry(process.env.MONGO_URI);
    console.log('✅ MongoDB connected successfully');

    mongoose.connection.on('disconnected', () => console.warn('⚠️  MongoDB disconnected'));
    mongoose.connection.on('reconnected', () => console.log('✅ MongoDB reconnected'));

    const PORT = process.env.PORT || 5000;
    const server = app.listen(PORT, '0.0.0.0', () => {
        console.log(`✅ Server running on http://localhost:${PORT}`);
        console.log(`✅ Environment: ${process.env.NODE_ENV || 'development'}`);
    });

    initSocket(server);

    const gracefulShutdown = async (signal) => {
        console.log(`🛑 Received ${signal}, shutting down`);
        try {
            await new Promise((resolve) => server.close(resolve));
            await mongoose.connection.close();
            process.exit(0);
        } catch (error) {
            console.error('Error during shutdown:', error);
            process.exit(1);
        }
    };

    process.once('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.once('SIGINT', () => gracefulShutdown('SIGINT'));

    return server;
};
