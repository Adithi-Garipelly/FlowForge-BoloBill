import { Router } from 'express';
import {
  createEstimate,
  getEstimateById,
  listEstimates,
  updateEstimate,
  updateEstimateStatus,
} from '../controllers/estimateController.ts';

const router = Router();

router.get('/', listEstimates);
router.post('/', createEstimate);
router.get('/:id', getEstimateById);
router.put('/:id', updateEstimate);
router.patch('/:id/status', updateEstimateStatus);

export default router;
