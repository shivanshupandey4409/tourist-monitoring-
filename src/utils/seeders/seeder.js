import { faker } from '@faker-js/faker';
import { config } from 'dotenv';
import mongoose from 'mongoose';
import {
    generateAttractionData,
    generateIncidentData,
    generateMessageData,
    generateReviewData,
    generateSafetyAlertData,
    generateTouristData,
    generateWearableData
} from './generateDummyData.js';

import Attraction from '../../models/Attraction.js';
import Incident from '../../models/Incident.js';
import Message from '../../models/Message.js';
import Review from '../../models/Review.js';
import SafetyAlert from '../../models/SafetyAlert.js';
import SensorData from '../../models/SensorData.js';
import Tourist from '../../models/Tourist.js';

config();

const MODELS = [Tourist, Incident, Attraction, Review, SafetyAlert, Message, SensorData];

const seedDatabase = async () => {
    try {
        if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set');
        await mongoose.connect(process.env.MONGO_URI);
        console.log('Connected to MongoDB...');

        // Clear existing data
        await Promise.all(MODELS.map((Model) => Model.deleteMany({})));
        console.log('Cleared existing data...');

        // --refresh also rebuilds indexes (drops stale ones, e.g. the old invalid 2dsphere indexes)
        if (process.argv.includes('--refresh')) {
            await Promise.all(MODELS.map((Model) => Model.syncIndexes()));
            console.log('Synced indexes...');
        }

        const savedTourists = await Tourist.insertMany(await generateTouristData(50));
        console.log(`Inserted ${savedTourists.length} tourists (password: password123)`);

        const savedAttractions = await Attraction.insertMany(generateAttractionData(30));
        console.log(`Inserted ${savedAttractions.length} attractions`);

        // timestamps:false keeps the generated createdAt dates (spread over 14 days for the charts)
        await Incident.insertMany(generateIncidentData(savedTourists, 20), { timestamps: false });
        console.log('Inserted incidents');

        await Message.insertMany(generateMessageData(savedTourists), { timestamps: false });
        console.log('Inserted demo chat messages');

        const wearables = generateWearableData(savedTourists);
        await Tourist.bulkWrite(wearables.devices.map(({ touristId, deviceId, device }) => ({
            updateOne: { filter: { _id: touristId }, update: { $set: { deviceId, device } } }
        })));
        await SensorData.insertMany(wearables.readings);
        console.log(`Paired ${wearables.devices.length} demo smart bands with heart-rate / oxygen readings`);

        await Review.insertMany(generateReviewData(savedTourists, savedAttractions, 100));
        console.log('Inserted reviews');

        const attractionIds = savedAttractions.map((a) => a._id);
        const safetyAlerts = generateSafetyAlertData(15).map((alert) => ({
            ...alert,
            affectedAttractions: faker.helpers.arrayElements(attractionIds, { min: 1, max: 3 })
        }));
        await SafetyAlert.insertMany(safetyAlerts);
        console.log('Inserted safety alerts');

        console.log('Database seeded successfully!');
        await mongoose.disconnect();
        process.exit(0);
    } catch (error) {
        console.error('Error seeding database:', error);
        await mongoose.disconnect().catch(() => {});
        process.exit(1);
    }
};

seedDatabase();
