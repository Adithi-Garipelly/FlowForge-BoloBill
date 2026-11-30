import { Router } from 'express';
import {
  getVoiceStatus,
  interpretVoiceCommand,
  transcribeVoiceAudio,
  warmupWisprEndpoint,
} from '../controllers/voiceController.ts';

const router = Router();

router.get('/status', getVoiceStatus);
router.post('/warmup', warmupWisprEndpoint);
router.post('/transcribe', transcribeVoiceAudio);
router.post('/interpret', interpretVoiceCommand);

export default router;
