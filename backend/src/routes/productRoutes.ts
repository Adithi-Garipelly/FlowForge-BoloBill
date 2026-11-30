import { Router } from 'express';
import {
  createProduct,
  deleteProduct,
  importProductsCsv,
  listProducts,
  updateProduct,
} from '../controllers/productController.ts';

const router = Router();

router.get('/', listProducts);
router.post('/', createProduct);
router.post('/import', importProductsCsv);
router.put('/:id', updateProduct);
router.delete('/:id', deleteProduct);

export default router;
