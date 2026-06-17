/**
 * SATRIA Camera / Selfie Module
 */
const SatriaCamera = {
  stream: null,
  video: null,

  async open() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false
      });
      return this.stream;
    } catch (err) {
      if (err.name === 'NotAllowedError') {
        throw new Error('Akses kamera ditolak. Sila benarkan kamera untuk mengambil selfie.');
      }
      throw new Error('Kamera tidak tersedia pada peranti ini.');
    }
  },

  attachToVideo(videoElement) {
    this.video = videoElement;
    if (this.stream) {
      videoElement.srcObject = this.stream;
      videoElement.play();
    }
  },

  capture() {
    if (!this.video) throw new Error('Kamera belum dibuka.');

    const canvas = document.createElement('canvas');
    canvas.width = this.video.videoWidth;
    canvas.height = this.video.videoHeight;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(this.video, 0, 0);

    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.85);
    });
  },

  captureAsDataURL() {
    if (!this.video) return null;
    const canvas = document.createElement('canvas');
    canvas.width = this.video.videoWidth;
    canvas.height = this.video.videoHeight;
    canvas.getContext('2d').drawImage(this.video, 0, 0);
    return canvas.toDataURL('image/jpeg', 0.85);
  },

  close() {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
      this.video = null;
    }
  },

  async takeSelfieModal() {
    return new Promise(async (resolve, reject) => {
      try {
        await this.open();
      } catch (err) {
        reject(err);
        return;
      }

      const overlay = document.createElement('div');
      overlay.className = 'modal-overlay';
      overlay.innerHTML = `
        <div class="modal" style="max-width:480px">
          <div class="modal-header">
            <h3>Ambil Selfie</h3>
            <button class="modal-close" id="cam-close">&times;</button>
          </div>
          <div class="modal-body">
            <div class="camera-container">
              <video id="selfie-video" autoplay playsinline muted></video>
              <div class="camera-overlay">
                <button class="btn btn-primary btn-lg" id="cam-capture">📸 Ambil Gambar</button>
              </div>
            </div>
            <canvas id="selfie-canvas" class="hidden"></canvas>
            <img id="selfie-preview" class="camera-preview hidden" alt="Selfie preview">
          </div>
          <div class="modal-footer">
            <button class="btn btn-secondary" id="cam-retake" style="display:none">Ambil Semula</button>
            <button class="btn btn-primary" id="cam-confirm" style="display:none">Sahkan</button>
          </div>
        </div>`;

      document.body.appendChild(overlay);

      const video = overlay.querySelector('#selfie-video');
      const preview = overlay.querySelector('#selfie-preview');
      const captureBtn = overlay.querySelector('#cam-capture');
      const retakeBtn = overlay.querySelector('#cam-retake');
      const confirmBtn = overlay.querySelector('#cam-confirm');
      const closeBtn = overlay.querySelector('#cam-close');
      let capturedBlob = null;

      this.attachToVideo(video);

      const cleanup = () => { this.close(); overlay.remove(); };

      closeBtn.onclick = () => { cleanup(); reject(new Error('Selfie dibatalkan.')); };

      captureBtn.onclick = async () => {
        capturedBlob = await this.capture();
        const url = URL.createObjectURL(capturedBlob);
        preview.src = url;
        preview.classList.remove('hidden');
        video.classList.add('hidden');
        captureBtn.style.display = 'none';
        retakeBtn.style.display = 'inline-flex';
        confirmBtn.style.display = 'inline-flex';
      };

      retakeBtn.onclick = () => {
        preview.classList.add('hidden');
        video.classList.remove('hidden');
        captureBtn.style.display = 'inline-flex';
        retakeBtn.style.display = 'none';
        confirmBtn.style.display = 'none';
        capturedBlob = null;
      };

      confirmBtn.onclick = () => {
        cleanup();
        resolve(capturedBlob);
      };
    });
  }
};

window.SatriaCamera = SatriaCamera;
