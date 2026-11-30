import { Router } from 'express';
import {
  createReminder,
  deleteReminder,
  listReminders,
  updateReminder,
} from '../controllers/reminderController.ts';

const router = Router();

router.get('/', listReminders);
router.post('/', createReminder);
router.patch('/:id', updateReminder);
router.delete('/:id', deleteReminder);

export default router;

