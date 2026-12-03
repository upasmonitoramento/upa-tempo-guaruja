const express = require('express')
const auth = require('../middlewares/auth')
const role = require('../middlewares/role')
const help = require('../data/admin-help.json')
const router = express.Router()

// The catalogue is served only through current-session authorization, never as a public asset.
router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next() })
router.use(auth, role('admin'))
router.get('/', (req, res) => res.json(help))

module.exports = router
