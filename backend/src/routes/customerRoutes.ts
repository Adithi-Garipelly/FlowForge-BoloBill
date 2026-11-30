import { Router } from 'express';
import {
  createCustomer,
  getCustomerById,
  listCustomers,
  updateCustomer,
} from '../controllers/customerController.ts';

const router = Router();

router.get('/', listCustomers);
router.post('/', createCustomer);
router.get('/:id', getCustomerById);
router.put('/:id', updateCustomer);

export default router;
