
import express from 'express';
import mongoose from 'mongoose';

const router = express.Router();

const policySchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        required: true,
        index: true
    },
    type: {
        type: String,
        enum: ['Life', 'Bike', 'Car', 'Health'],
        required: true
    },
    insurer: { type: String, required: true, trim: true },
    number: { type: String, required: true, trim: true },
    plan: String,
    mode: {
        type: String,
        enum: ['Monthly', 'Quarterly', 'Half-yearly', 'Yearly'],
        default: 'Monthly'
    },
    start: { type: String, required: true },
    expiry: { type: String, required: true },
    agency: String,
    premium: Number,
    lateFee: Number,
    lastPremium: String,
    sumAssured: Number,
    sb: Number,
    maturityDate: String,
    maturityAmt: Number,
    holder: String,
    mobile: String,
    dob: String,
    pan: String,
    aadhaar: { type: String, maxlength: 4 },
    nomName: String,
    nomRel: String,
    nomAge: Number
}, { timestamps: true });

policySchema.index({ userId: 1, number: 1 }, { unique: true });

const Policy = mongoose.models.Policy ||
    mongoose.model('Policy', policySchema);

const FIELDS = Object.keys(policySchema.paths).filter(
    key => !['_id', '__v', 'userId', 'createdAt', 'updatedAt'].includes(key)
);

const pick = body => Object.fromEntries(
    FIELDS.filter(key => body[key] !== undefined)
        .map(key => [key, body[key]])
);

const out = doc => {
    const obj = doc.toObject();
    obj._id = String(obj._id);
    delete obj.userId;
    delete obj.__v;
    return obj;
};

// GET ALL POLICIES
router.get('/', async (req, res) => {
    try {
        const policies = await Policy.find({
            userId: req.user.id
        }).sort({ expiry: 1 });

        res.json(policies.map(out));
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ADD POLICY
router.post('/', async (req, res) => {
    try {
        const policy = await Policy.create({
            ...pick(req.body),
            userId: req.user.id
        });

        res.status(201).json(out(policy));
    } catch (error) {
        res.status(error.code === 11000 ? 409 : 400).json({
            error: error.code === 11000
                ? 'This policy number already exists.'
                : error.message
        });
    }
});

// UPDATE POLICY
router.put('/:id', async (req, res) => {
    try {
        const policy = await Policy.findOneAndUpdate(
            {
                _id: req.params.id,
                userId: req.user.id
            },
            pick(req.body),
            { new: true, runValidators: true }
        );

        if (!policy) {
            return res.status(404).json({
                error: 'Policy not found.'
            });
        }

        res.json(out(policy));
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

// DELETE POLICY
router.delete('/:id', async (req, res) => {
    try {
        const policy = await Policy.findOneAndDelete({
            _id: req.params.id,
            userId: req.user.id
        });

        if (!policy) {
            return res.status(404).json({
                error: 'Policy not found.'
            });
        }

        res.json({ ok: true });
    } catch (error) {
        res.status(400).json({ error: error.message });
    }
});

export default router;
