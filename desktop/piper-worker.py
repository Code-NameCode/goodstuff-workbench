import base64
import io
import json
import os
import sys
import wave

os.environ['OMP_NUM_THREADS'] = '1'
os.environ['OPENBLAS_NUM_THREADS'] = '1'
os.environ['MKL_NUM_THREADS'] = '1'

import onnxruntime as ort
from piper import PiperVoice
from piper.config import PiperConfig, SynthesisConfig

model = sys.argv[1]
with open(model + '.json', encoding='utf-8') as config_file:
    config = PiperConfig.from_dict(json.load(config_file))
options = ort.SessionOptions()
options.intra_op_num_threads = 1
options.inter_op_num_threads = 1
options.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL
voice = PiperVoice(session=ort.InferenceSession(model, sess_options=options, providers=['CPUExecutionProvider']), config=config)

for line in sys.stdin:
    request = json.loads(line)
    try:
        output = io.BytesIO()
        with wave.open(output, 'wb') as wav:
            voice.synthesize_wav(request['text'], wav, SynthesisConfig(length_scale=1.04))
        response = {'id': request['id'], 'wav': base64.b64encode(output.getvalue()).decode('ascii')}
    except Exception as error:
        response = {'id': request['id'], 'error': str(error)}
    print(json.dumps(response), flush=True)
