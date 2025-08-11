const express = require('express');
const Message = require('../models/Message');
const User = require('../models/User');
const jwt = require('jsonwebtoken');
const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret';

// Simple auth middleware
async function auth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) return res.status(401).json({ message: 'Token manquant' });
  const token = authHeader.split(' ')[1];
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.userId = payload.id;
    next();
  } catch (err) {
    return res.status(401).json({ message: 'Token invalide' });
  }
}

// Send message
router.post('/', auth, async (req, res) => {
  try {
    const { recipientUsername, content } = req.body;
    if (!recipientUsername || !content) return res.status(400).json({ message: 'Champs manquants' });
    const recipient = await User.findOne({ username: recipientUsername.toLowerCase() });
    if (!recipient) return res.status(404).json({ message: 'Destinataire introuvable' });
    const msg = new Message({ sender: req.userId, recipient: recipient._id, content });
    await msg.save();
    res.json({ message: 'Message envoyé', id: msg._id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// Inbox
router.get('/inbox', auth, async (req, res) => {
  try {
    const msgs = await Message.find({ recipient: req.userId }).sort({ createdAt: -1 }).populate('sender', 'displayName username');
    res.json({ messages: msgs });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// View message -> set viewed + expiresAt
router.get('/:id/view', auth, async (req, res) => {
  try {
    const msg = await Message.findById(req.params.id).populate('sender', 'displayName username');
    if (!msg) return res.status(404).json({ message: 'Message introuvable' });
    if (msg.recipient.toString() !== req.userId) return res.status(403).json({ message: 'Accès refusé' });
    if (!msg.viewed) {
      msg.viewed = true;
      msg.viewedAt = new Date();
      msg.expiresAt = new Date(Date.now() + 10 * 1000);
      await msg.save();
    }
    res.json({ content: msg.content, sender: msg.sender, viewedAt: msg.viewedAt });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

// Delete
router.delete('/:id', auth, async (req, res) => {
  try {
    const msg = await Message.findById(req.params.id);
    if (!msg) return res.status(404).json({ message: 'Message introuvable' });
    if (msg.recipient.toString() !== req.userId && msg.sender.toString() !== req.userId) return res.status(403).json({ message: 'Accès refusé' });
    await Message.deleteOne({ _id: msg._id });
    res.json({ message: 'Message supprimé' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
});

module.exports = router;
