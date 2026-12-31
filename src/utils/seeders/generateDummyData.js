import { faker } from '@faker-js/faker';
import bcrypt from 'bcryptjs';

// Real tourist places (with real coordinates), so the maps, Explore list and incidents look like the real thing
const PLACES = [
    { name: 'Taj Mahal', city: 'Agra', category: 'Historical', lat: 27.1751, lng: 78.0421, closed: ['Friday'], description: 'White marble mausoleum built by Shah Jahan on the banks of the Yamuna.' },
    { name: 'Red Fort', city: 'Delhi', category: 'Historical', lat: 28.6562, lng: 77.2410, closed: ['Monday'], description: 'Mughal fort of red sandstone where the Prime Minister hoists the flag on Independence Day.' },
    { name: 'Qutub Minar', city: 'Delhi', category: 'Historical', lat: 28.5245, lng: 77.1855, description: 'A 73-metre minaret from the 12th century, surrounded by ancient ruins.' },
    { name: 'India Gate', city: 'Delhi', category: 'Cultural', lat: 28.6129, lng: 77.2295, open: '00:00', close: '23:59', description: 'War memorial on Kartavya Path, busy with families every evening.' },
    { name: 'Hawa Mahal', city: 'Jaipur', category: 'Historical', lat: 26.9239, lng: 75.8267, description: 'The Palace of Winds, with 953 small windows looking over the old city.' },
    { name: 'Amber Fort', city: 'Jaipur', category: 'Historical', lat: 26.9855, lng: 75.8513, description: 'Hilltop fort of sandstone and marble with the famous Sheesh Mahal.' },
    { name: 'City Palace', city: 'Udaipur', category: 'Historical', lat: 24.5764, lng: 73.6835, description: 'Palace complex on the banks of Lake Pichola.' },
    { name: 'Mehrangarh Fort', city: 'Jodhpur', category: 'Historical', lat: 26.2978, lng: 73.0185, description: 'One of the largest forts in India, high above the blue city.' },
    { name: 'Golden Temple', city: 'Amritsar', category: 'Religious', lat: 31.6200, lng: 74.8765, open: '00:00', close: '23:59', description: 'Harmandir Sahib, the holiest Sikh gurdwara, with a langar that feeds thousands daily.' },
    { name: 'Gateway of India', city: 'Mumbai', category: 'Historical', lat: 18.9220, lng: 72.8347, open: '00:00', close: '23:59', description: 'Arch monument on the Mumbai waterfront, starting point for ferries to Elephanta.' },
    { name: 'Marine Drive', city: 'Mumbai', category: 'Cultural', lat: 18.9430, lng: 72.8238, open: '00:00', close: '23:59', description: 'Seafront promenade known as the Queen\'s Necklace.' },
    { name: 'Ellora Caves', city: 'Chhatrapati Sambhajinagar', category: 'Historical', lat: 20.0268, lng: 75.1771, closed: ['Tuesday'], description: 'Rock-cut Buddhist, Hindu and Jain caves, including the Kailasa temple.' },
    { name: 'Calangute Beach', city: 'Goa', category: 'Nature', lat: 15.5439, lng: 73.7553, open: '06:00', close: '20:00', description: 'Popular Goa beach with water sports and shacks.' },
    { name: 'Mysuru Palace', city: 'Mysuru', category: 'Historical', lat: 12.3052, lng: 76.6552, description: 'Royal palace lit up with thousands of bulbs on Sunday evenings.' },
    { name: 'Hampi', city: 'Hosapete', category: 'Historical', lat: 15.3350, lng: 76.4600, description: 'Ruins of the Vijayanagara empire among giant boulders.' },
    { name: 'Charminar', city: 'Hyderabad', category: 'Historical', lat: 17.3616, lng: 78.4747, description: 'Iconic 16th-century monument in the middle of the old city bazaars.' },
    { name: 'Meenakshi Amman Temple', city: 'Madurai', category: 'Religious', lat: 9.9195, lng: 78.1193, open: '05:00', close: '22:00', description: 'Temple with towering, colourful gopurams in the heart of Madurai.' },
    { name: 'Shore Temple', city: 'Mahabalipuram', category: 'Historical', lat: 12.6163, lng: 80.1993, description: 'Granite temple on the Bay of Bengal, a UNESCO World Heritage Site.' },
    { name: 'Alappuzha Backwaters', city: 'Alappuzha', category: 'Nature', lat: 9.4981, lng: 76.3388, open: '06:00', close: '18:00', description: 'Houseboat rides through canals, lakes and paddy fields.' },
    { name: 'Munnar Tea Gardens', city: 'Munnar', category: 'Nature', lat: 10.0889, lng: 77.0595, description: 'Rolling green tea estates in the Western Ghats.' },
    { name: 'Victoria Memorial', city: 'Kolkata', category: 'Cultural', lat: 22.5448, lng: 88.3426, closed: ['Monday'], description: 'Marble museum hall with gardens, built in memory of Queen Victoria.' },
    { name: 'Tiger Hill', city: 'Darjeeling', category: 'Nature', lat: 27.0130, lng: 88.2610, open: '04:00', close: '18:00', description: 'Sunrise view over Kanchenjunga.' },
    { name: 'Kaziranga National Park', city: 'Kaziranga', category: 'Nature', lat: 26.5775, lng: 93.1711, open: '07:00', close: '16:00', description: 'Home of the one-horned rhinoceros; jeep and elephant safaris.' },
    { name: 'Dashashwamedh Ghat', city: 'Varanasi', category: 'Religious', lat: 25.3069, lng: 83.0104, open: '00:00', close: '23:59', description: 'The main ghat on the Ganga, known for the evening aarti.' },
    { name: 'Laxman Jhula', city: 'Rishikesh', category: 'Adventure', lat: 30.1260, lng: 78.3290, open: '00:00', close: '23:59', description: 'Suspension bridge over the Ganga; base for river rafting.' },
    { name: 'Solang Valley', city: 'Manali', category: 'Adventure', lat: 32.3165, lng: 77.1580, description: 'Paragliding, zorbing and skiing in the Himalayas.' },
    { name: 'Konark Sun Temple', city: 'Konark', category: 'Religious', lat: 19.8876, lng: 86.0945, description: '13th-century temple shaped like a giant chariot of the Sun God.' },
    { name: 'Khajuraho Temples', city: 'Khajuraho', category: 'Historical', lat: 24.8318, lng: 79.9199, description: 'Temples famous for their detailed stone carvings.' },
    { name: 'Mahabodhi Temple', city: 'Bodh Gaya', category: 'Religious', lat: 24.6959, lng: 84.9911, open: '05:00', close: '21:00', description: 'Where the Buddha attained enlightenment under the Bodhi tree.' },
    { name: 'Sabarmati Ashram', city: 'Ahmedabad', category: 'Cultural', lat: 23.0607, lng: 72.5809, description: 'Mahatma Gandhi\'s home during the freedom struggle.' }
];

// A point within roughly `km` kilometres of a place
const nearPlace = (place, km = 1.5) => {
    const offset = () => (Math.random() * 2 - 1) * (km / 111);
    return {
        latitude: Number((place.lat + offset()).toFixed(5)),
        longitude: Number((place.lng + offset()).toFixed(5))
    };
};

// Common Indian names and real cities, so the demo data looks like the app's actual users
const FIRST_NAMES = [
    'Aarav', 'Vivaan', 'Aditya', 'Arjun', 'Rohan', 'Ishaan', 'Kabir', 'Rahul', 'Karan', 'Siddharth',
    'Varun', 'Nikhil', 'Kunal', 'Harsh', 'Manish', 'Vikram', 'Suresh', 'Amit', 'Rajesh', 'Farhan',
    'Gurpreet', 'Sanjay', 'Abhishek', 'Yash', 'Omkar', 'Tejas', 'Arnav', 'Pranav', 'Venkat', 'Imran',
    'Ananya', 'Diya', 'Priya', 'Kavya', 'Meera', 'Saanvi', 'Neha', 'Pooja', 'Aditi', 'Sneha',
    'Riya', 'Tanvi', 'Shreya', 'Anjali', 'Lakshmi', 'Deepika', 'Kiran', 'Swati', 'Zoya', 'Harpreet',
    'Bhavna', 'Pallavi', 'Nisha', 'Divya', 'Isha', 'Aishwarya', 'Gayatri', 'Fatima', 'Nandini', 'Sunita'
];
const LAST_NAMES = [
    'Sharma', 'Verma', 'Iyer', 'Nair', 'Reddy', 'Patel', 'Gupta', 'Mehta', 'Banerjee', 'Chatterjee',
    'Singh', 'Kaur', 'Das', 'Menon', 'Pillai', 'Joshi', 'Kulkarni', 'Deshpande', 'Rao', 'Naidu',
    'Khan', 'Bose', 'Mukherjee', 'Agarwal', 'Chauhan', 'Yadav', 'Shetty', 'Kapoor', 'Malhotra', 'Saxena'
];
const CITIES_BY_STATE = {
    'Andhra Pradesh': ['Visakhapatnam', 'Vijayawada', 'Tirupati'],
    'Assam': ['Guwahati', 'Dibrugarh', 'Silchar'],
    'Bihar': ['Patna', 'Gaya', 'Bhagalpur'],
    'Gujarat': ['Ahmedabad', 'Surat', 'Vadodara'],
    'Karnataka': ['Bengaluru', 'Mysuru', 'Mangaluru'],
    'Kerala': ['Kochi', 'Thiruvananthapuram', 'Kozhikode'],
    'Madhya Pradesh': ['Bhopal', 'Indore', 'Gwalior'],
    'Maharashtra': ['Mumbai', 'Pune', 'Nagpur'],
    'Punjab': ['Amritsar', 'Ludhiana', 'Jalandhar'],
    'Rajasthan': ['Jaipur', 'Udaipur', 'Jodhpur'],
    'Tamil Nadu': ['Chennai', 'Madurai', 'Coimbatore'],
    'Telangana': ['Hyderabad', 'Warangal', 'Nizamabad'],
    'Uttar Pradesh': ['Lucknow', 'Varanasi', 'Agra'],
    'West Bengal': ['Kolkata', 'Darjeeling', 'Siliguri']
};

const STREETS = [
    'MG Road', 'Station Road', 'Nehru Nagar', 'Gandhi Chowk', 'Civil Lines', 'Park Street',
    'Brigade Road', 'Anna Salai', 'Ashok Nagar', 'Shivaji Nagar', 'Lake Road', 'Temple Street'
];

// Generate tourist profile data
export const generateTouristData = async (count = 50) => {
    const tourists = [];
    const states = Object.keys(CITIES_BY_STATE);
    const usedEmails = new Set();

    // insertMany() skips the model's pre-save hook, so hash here - once, since every
    // seeded tourist shares the same password (hashing 50x was the slowest part of seeding).
    const hashedPassword = await bcrypt.hash('password123', 10);

    for (let i = 0; i < count; i++) {
        const place = faker.helpers.arrayElement(PLACES); // where the tourist is right now
        const coords = nearPlace(place);
        const docType = faker.helpers.arrayElement(['passport', 'aadhaar', 'driving_license']);
        const firstName = faker.helpers.arrayElement(FIRST_NAMES);
        const lastName = faker.helpers.arrayElement(LAST_NAMES);
        const state = faker.helpers.arrayElement(states);
        const city = faker.helpers.arrayElement(CITIES_BY_STATE[state]);
        const street = `${faker.number.int({ min: 1, max: 250 })}, ${faker.helpers.arrayElement(STREETS)}`;
        // email has a unique index: add a number only when the name is already taken
        const base = `${firstName}.${lastName}`.toLowerCase();
        let email = `${base}@example.com`;
        for (let n = 2; usedEmails.has(email); n++) email = `${base}${n}@example.com`;
        usedEmails.add(email);

        tourists.push({
            email,
            kycDetails: {
                documentType: docType,
                documentNumber: faker.string.alphanumeric(12).toUpperCase(),
                verified: faker.datatype.boolean(0.8)
            },
            password: hashedPassword,
            personalInfo: {
                firstName,
                lastName,
                phoneNumber: '+91' + faker.string.numeric({ length: 10, allowLeadingZeros: false }),
                dateOfBirth: faker.date.past({ years: 50 }),
                nationality: faker.helpers.arrayElement(['Indian', 'NRI']),
                address: {
                    street,
                    city,
                    state,
                    country: 'India',
                    pinCode: faker.string.numeric({ length: 6, allowLeadingZeros: false })
                }
            },
            travelInfo: {
                purpose: faker.helpers.arrayElement(['Tourism', 'Business', 'Pilgrimage', 'Adventure']),
                duration: faker.number.int({ min: 1, max: 30 }),
                groupSize: faker.number.int({ min: 1, max: 10 })
            },
            currentLocation: {
                coordinates: coords,
                accuracy: faker.number.float({ min: 5, max: 50 }),
                timestamp: new Date(),
                address: `Near ${place.name}, ${place.city}`
            },
            emergencyContacts: [{
                name: `${faker.helpers.arrayElement(FIRST_NAMES)} ${lastName}`, // family member
                relationship: faker.helpers.arrayElement(['Parent', 'Spouse', 'Sibling']),
                phoneNumber: '+91' + faker.string.numeric({ length: 10, allowLeadingZeros: false })
            }],
            healthInfo: {
                bloodGroup: faker.helpers.arrayElement(['A+', 'B+', 'O+', 'AB+', 'A-', 'B-', 'O-', 'AB-']),
                allergies: faker.helpers.arrayElements(['Peanuts', 'Dairy', 'Dust', 'Penicillin'], { min: 0, max: 2 }),
                medications: faker.helpers.arrayElements(['Blood pressure tablets', 'Insulin', 'Asthma inhaler'], { min: 0, max: 1 })
            },
            documents: {
                type: faker.helpers.arrayElement(['Passport', 'Aadhar Card', 'Driving License']),
                number: faker.string.alphanumeric(12).toUpperCase(),
                issuedBy: 'Government of India',
                validUntil: faker.date.future()
            },
            status: faker.helpers.arrayElement(['active', 'inactive', 'emergency']),
            lastActiveAt: faker.date.recent(),
            safetyScore: faker.number.int({ min: 50, max: 100 }),
            riskLevel: faker.helpers.arrayElement(['low', 'medium', 'high']),
            isVerified: faker.datatype.boolean(0.8)
        });
    }
    return tourists;
};

// What each kind of incident typically looks like
const INCIDENT_DESCRIPTIONS = {
    'Panic Button': ['SOS pressed from the TrustTrip app', 'Panic button pressed near the main entrance'],
    'Geofence Breach': ['Entered a restricted zone', 'Entered a high-risk area after sunset'],
    'Health Emergency': ['Reported dizziness and breathlessness', 'Wearable reported an abnormal heart rate'],
    'Medical Emergency': ['Slipped on the steps, possible ankle injury', 'Heat exhaustion reported by the tour guide'],
    'Security Threat': ['Reported being followed by a stranger', 'Phone snatched near the market'],
    'Route Deviation': ['Taxi left the planned route by 4 km', 'Moved far away from the planned itinerary'],
    'Prolonged Inactivity': ['No movement or response for over 2 hours'],
    'Weather Alert': ['Stuck in heavy rain, road flooded', 'Trek paused because of a landslide warning']
};

// Generate incident data
export const generateIncidentData = (tourists, count = 20) => {
    const incidents = [];
    // Must match the enum in models/Incident.js
    const incidentTypes = Object.keys(INCIDENT_DESCRIPTIONS);

    for (let i = 0; i < count; i++) {
        const tourist = faker.helpers.arrayElement(tourists);
        const coords = tourist.currentLocation?.coordinates || nearPlace(faker.helpers.arrayElement(PLACES));
        const type = faker.helpers.arrayElement(incidentTypes);
        const status = faker.helpers.arrayElement(['New', 'Acknowledged', 'In Progress', 'Resolved']);
        const createdAt = faker.date.recent({ days: 14 });

        incidents.push({
            touristId: tourist._id,
            type,
            description: faker.helpers.arrayElement(INCIDENT_DESCRIPTIONS[type]),
            location: {
                type: 'Point',
                coordinates: [coords.longitude, coords.latitude], // GeoJSON order
                address: tourist.currentLocation?.address || ''
            },
            severity: faker.helpers.arrayElement(['Low', 'Medium', 'High', 'Critical']),
            status,
            createdAt,
            resolvedAt: status === 'Resolved' ? new Date(createdAt.getTime() + 60 * 60 * 1000) : undefined,
            assignedTo: faker.helpers.maybe(() => faker.helpers.arrayElement(['Police', 'Medical Staff', 'Tourist Guide']), { probability: 0.6 })
        });
    }
    return incidents;
};

const HOTELS = ['Hotel Shanti Palace', 'Hotel Sagar Residency', 'Hotel Ashoka', 'Hotel Surya Inn', 'Hotel Heritage View'];
const RESTAURANTS = ['Annapurna Restaurant', 'Spice Garden', 'Shree Bhojanalaya', 'Sagar Ratna Dhaba', 'Masala Kitchen'];

// Generate attraction data (one per real place)
export const generateAttractionData = (count = PLACES.length) => PLACES.slice(0, count).map((place) => {
    const isFree = ['Religious'].includes(place.category) || (place.open === '00:00');
    return {
        name: place.name,
        description: place.description,
        category: place.category,
        location: {
            coordinates: { latitude: place.lat, longitude: place.lng },
            address: `${place.name}, ${place.city}`
        },
        images: Array(3).fill().map(() => faker.image.url()),
        openingHours: {
            open: place.open || '09:00',
            close: place.close || '18:00',
            holidays: place.closed || []
        },
        ticketPrice: isFree
            ? { adult: 0, child: 0, foreign: 0 }
            : {
                adult: faker.helpers.arrayElement([20, 30, 40, 50, 100]),
                child: 0,
                foreign: faker.helpers.arrayElement([300, 500, 600, 1100])
            },
        ratings: {
            average: faker.number.float({ min: 4, max: 4.9, multipleOf: 0.1 }),
            count: faker.number.int({ min: 800, max: 25000 })
        },
        facilities: faker.helpers.arrayElements([
            'Parking', 'Restrooms', 'Drinking Water', 'Cloak Room', 'Guide Service',
            'Wheelchair Access', 'Photography Allowed'
        ], { min: 3, max: 6 }),
        safetyMetrics: {
            crowdDensity: faker.helpers.arrayElement(['Low', 'Medium', 'High']),
            securityLevel: faker.helpers.arrayElement(['Basic', 'Medium', 'High']),
            emergencyServices: faker.helpers.arrayElement(['Available', 'On Call', '24/7'])
        },
        nearbyServices: [
            { name: `${place.city} Police Station`, type: 'Police Station', distance: faker.number.float({ min: 0.3, max: 3, multipleOf: 0.1 }) },
            { name: `${place.city} Government Hospital`, type: 'Hospital', distance: faker.number.float({ min: 0.5, max: 5, multipleOf: 0.1 }) },
            { name: faker.helpers.arrayElement(HOTELS), type: 'Hotel', distance: faker.number.float({ min: 0.2, max: 2, multipleOf: 0.1 }) },
            { name: faker.helpers.arrayElement(RESTAURANTS), type: 'Restaurant', distance: faker.number.float({ min: 0.1, max: 1.5, multipleOf: 0.1 }) }
        ]
    };
});

const REVIEWS = [
    ['Must visit', 'Absolutely beautiful. Go early in the morning to avoid the crowd.'],
    ['Felt safe with family', 'Security staff everywhere and clean restrooms. Kids loved it.'],
    ['Crowded on weekends', 'Lovely place but very crowded on Sunday. Weekdays are better.'],
    ['Worth the trip', 'The guide explained the history well. Carry water, it gets hot.'],
    ['Peaceful evening', 'Stayed till sunset, very peaceful. Parking was easy.'],
    ['Beware of touts', 'Nice place, but ignore people offering fake tickets outside.']
];

// Generate review data
export const generateReviewData = (tourists, attractions, count = 100) => {
    const reviews = [];

    for (let i = 0; i < count; i++) {
        const tourist = faker.helpers.arrayElement(tourists);
        const attraction = faker.helpers.arrayElement(attractions);
        const [title, content] = faker.helpers.arrayElement(REVIEWS);

        reviews.push({
            touristId: tourist._id,
            attractionId: attraction._id,
            rating: faker.number.int({ min: 3, max: 5 }),
            title,
            content,
            visitDate: faker.date.recent(),
            photos: faker.helpers.maybe(() =>
                Array(2).fill().map(() => faker.image.url()),
                { probability: 0.3 }
            ),
            tags: faker.helpers.arrayElements([
                'Family Friendly', 'Worth the Price', 'Clean', 'Crowded',
                'Beautiful', 'Historic', 'Peaceful', 'Must Visit'
            ], { min: 1, max: 4 }),
            helpfulVotes: faker.number.int({ min: 0, max: 50 }),
            isVerified: faker.datatype.boolean(0.9)
        });
    }
    return reviews;
};

const SAFETY_ALERTS = [
    { type: 'Weather Warning', place: 'Munnar Tea Gardens', title: 'Heavy rain warning in Munnar', description: 'IMD has issued an orange alert. Avoid trekking and drive slowly on ghat roads.' },
    { type: 'Natural Disaster', place: 'Solang Valley', title: 'Landslide risk on the Manali–Solang road', description: 'Some stretches are closed. Check with local police before travelling.' },
    { type: 'Crowd Management', place: 'Golden Temple', title: 'Large crowds expected for Gurpurab', description: 'Expect long queues. Keep children close and agree on a meeting point.' },
    { type: 'Crowd Management', place: 'Dashashwamedh Ghat', title: 'Heavy crowd at the evening aarti', description: 'Arrive early and keep your phone and wallet secure.' },
    { type: 'Transport Disruption', place: 'Gateway of India', title: 'Elephanta ferries suspended', description: 'Ferries are paused due to rough sea. Tickets will be refunded at the counter.' },
    { type: 'Security Threat', place: 'Charminar', title: 'Pickpocketing reported in the bazaar', description: 'Several phone thefts reported this week. Carry bags in front of you.' },
    { type: 'Health Advisory', place: 'Hawa Mahal', title: 'Heatwave in Jaipur', description: 'Temperatures above 44°C expected. Drink water and avoid going out at noon.' },
    { type: 'Weather Warning', place: 'Calangute Beach', title: 'Rough sea at Calangute', description: 'Swimming is not allowed beyond the red flags. Lifeguards are on duty.' },
    { type: 'Health Advisory', place: 'Kaziranga National Park', title: 'Carry mosquito repellent', description: 'Malaria cases reported in nearby villages. Use repellent and full sleeves.' },
    { type: 'Transport Disruption', place: 'Taj Mahal', title: 'Yamuna Expressway diversion', description: 'Traffic diverted near Agra due to fog. Expect delays in the morning.' },
    { type: 'Crowd Management', place: 'India Gate', title: 'Road closures for Republic Day rehearsal', description: 'Kartavya Path is closed to visitors in the morning this week.' },
    { type: 'Natural Disaster', place: 'Laxman Jhula', title: 'Ganga water level rising', description: 'Rafting is suspended until the water level drops.' },
    { type: 'Weather Warning', place: 'Tiger Hill', title: 'Dense fog at Tiger Hill', description: 'The sunrise view may not be visible. Drive with fog lights on.' },
    { type: 'Security Threat', place: 'Marine Drive', title: 'Fake taxi drivers reported', description: 'Use prepaid or app taxis and check the number plate before boarding.' },
    { type: 'Health Advisory', place: 'Alappuzha Backwaters', title: 'Drink only bottled water', description: 'Water-borne illness reported. Avoid street ice and tap water.' }
];

// Generate safety alert data
export const generateSafetyAlertData = (count = SAFETY_ALERTS.length) => SAFETY_ALERTS.slice(0, count).map((alert) => {
    const place = PLACES.find((p) => p.name === alert.place);
    return {
        type: alert.type,
        title: alert.title,
        description: alert.description,
        severity: faker.helpers.arrayElement(['Low', 'Medium', 'High', 'Critical']),
        location: {
            coordinates: { latitude: place.lat, longitude: place.lng },
            address: `${place.name}, ${place.city}`,
            radius: faker.number.int({ min: 1, max: 10 }) // km
        },
        startTime: faker.date.recent(),
        endTime: faker.date.soon(),
        status: faker.helpers.arrayElement(['Active', 'Resolved', 'Monitoring']),
        affectedAttractions: [], // To be filled after creation
        safetyMeasures: faker.helpers.arrayElements([
            'Avoid Area', 'Carry ID', 'Stay Indoors', 'Follow Guidelines',
            'Contact Authorities', 'Use Emergency Services'
        ], { min: 2, max: 4 }),
        updates: [
            { timestamp: faker.date.recent(), message: 'Local police and the tourism department have been informed.' },
            { timestamp: new Date(), message: 'The situation is being monitored. Follow the advice above.' }
        ]
    };
});

// Demo chats between tourists and the control room
const CHAT_SCRIPTS = [
    [
        ['tourist', 'Hi, is the old fort area safe to visit after sunset?'],
        ['admin', 'It is patrolled until 9 PM. Please stay on the lit main path and keep Live Protection on.'],
        ['tourist', 'Thank you, will do!']
    ],
    [
        ['tourist', 'I got separated from my group near the main market. What should I do?'],
        ['admin', 'Stay where you are, somewhere busy and well lit. Can you share your location here?'],
        ['tourist', 'Okay, sharing it now.']
    ],
    [
        ['admin', 'Heavy rain is expected in your area tonight. Please avoid the river ghats.'],
        ['tourist', 'Noted, thanks for the warning.']
    ],
    [
        ['tourist', 'Are prepaid taxis available at the railway station at night?'],
        ['admin', 'Yes - use the prepaid booth at exit 2 and avoid touts offering rides.']
    ],
    [
        ['tourist', 'A shopkeeper is asking me to pay five times the listed price and won\'t let me leave.'],
        ['admin', 'Are you safe right now? Local police have been informed of your location.'],
        ['tourist', 'Yes, I walked away. Thank you.']
    ]
];

// A few tourists with a paired smart band and ~90 minutes of heart-rate / oxygen readings.
// The first one shows an oxygen dip at the end, so the dashboard has something to flag.
export const generateWearableData = (tourists, count = 6) => {
    const devices = [];
    const readings = [];
    const now = Date.now();
    faker.helpers.arrayElements(tourists, count).forEach((tourist, i) => {
        const deviceId = `BAND-${faker.string.hexadecimal({ length: 6, prefix: '' }).toUpperCase()}`;
        const battery = faker.number.int({ min: 35, max: 95 });
        devices.push({
            touristId: tourist._id,
            deviceId,
            device: {
                name: i % 2 ? 'Smart watch' : 'Smart band',
                type: 'ble',
                pairedAt: new Date(now - faker.number.int({ min: 1, max: 6 }) * 24 * 60 * 60 * 1000),
                lastSeenAt: new Date(now - 60 * 1000),
                battery
            }
        });
        let heartRate = faker.number.int({ min: 64, max: 82 });
        for (let j = 29; j >= 0; j--) {
            heartRate = Math.min(105, Math.max(55, heartRate + faker.number.int({ min: -4, max: 4 })));
            const dip = i === 0 && j < 3; // last three readings of the first tourist
            const spo2 = dip ? faker.number.int({ min: 86, max: 89 }) : faker.number.int({ min: 95, max: 99 });
            readings.push({
                userId: tourist._id,
                deviceId,
                heartbeat: dip ? heartRate + 25 : heartRate,
                spo2,
                battery,
                crash: false,
                source: 'phone',
                emergencyTriggered: spo2 < 90,
                timestamp: new Date(now - j * 3 * 60 * 1000 - 60 * 1000)
            });
        }
    });
    return { devices, readings };
};

export const generateMessageData = (tourists, conversations = CHAT_SCRIPTS.length) => {
    const messages = [];
    faker.helpers.arrayElements(tourists, conversations).forEach((tourist, i) => {
        const script = CHAT_SCRIPTS[i % CHAT_SCRIPTS.length];
        let time = faker.date.recent({ days: 3 }).getTime();
        script.forEach(([sender, text], j) => {
            time += faker.number.int({ min: 1, max: 15 }) * 60 * 1000;
            const lastMessage = j === script.length - 1;
            messages.push({
                touristId: tourist._id,
                sender,
                senderName: sender === 'admin' ? 'admin' : undefined,
                text,
                createdAt: new Date(time),
                updatedAt: new Date(time),
                // A tourist's last message is left unread so the dashboard shows unread badges
                readAt: lastMessage && sender === 'tourist' ? null : new Date(time + 60 * 1000)
            });
        });
    });
    // Messages are ordered by _id, so insert them oldest first
    return messages.sort((a, b) => a.createdAt - b.createdAt);
};
