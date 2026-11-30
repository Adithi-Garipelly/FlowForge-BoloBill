import { Router } from 'express';
import {
  createCreditTransaction,
  listDues,
  listPayments,
  recordPayment,
} from '../controllers/paymentController.ts';

const router = Router();

router.get('/dues', listDues);
router.post('/dues', createCreditTransaction);
router.get('/payments', listPayments);
router.post('/payments', recordPayment);

export default router;
