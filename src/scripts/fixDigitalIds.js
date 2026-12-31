// One-off maintenance script: gives a digitalId to any tourist that is missing one.
// Run from the project root: node src/scripts/fixDigitalIds.js
import 'dotenv/config';
import mongoose from 'mongoose';
import Tourist from '../models/Tourist.js';

const generateDigitalId = () => {
  const timestamp = Date.now().toString(36);
  const randomStr = Math.random().toString(36).substring(2, 10);
  return `DI-${timestamp}-${randomStr}`.toUpperCase();
};

const fixExistingDigitalIds = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/smart_tourist');

    // { digitalId: null } matches both null and missing fields
    const tourists = await Tourist.find({ digitalId: null }, '_id').lean();
    console.log(`Found ${tourists.length} documents with no digitalId`);

    if (tourists.length > 0) {
      await Tourist.bulkWrite(tourists.map((t) => ({
        updateOne: { filter: { _id: t._id }, update: { $set: { digitalId: generateDigitalId() } } }
      })));
      console.log('All documents updated successfully');
    }

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('Error fixing digitalIds:', error);
    await mongoose.disconnect();
    process.exit(1);
  }
};

fixExistingDigitalIds();
