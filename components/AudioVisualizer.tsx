
import React, { useEffect, useRef } from 'react';

interface AudioVisualizerProps {
  stream?: MediaStream | null;
  analyser?: AnalyserNode | null;
  isActive: boolean;
  color?: string;
  barCount?: number;
  height?: number;
}

export const AudioVisualizer: React.FC<AudioVisualizerProps> = ({ 
  stream, 
  analyser: externalAnalyser,
  isActive, 
  color = '#3b82f6',
  barCount = 32,
  height = 60
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const internalAnalyserRef = useRef<AnalyserNode | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);

  // Cleanup internal audio context on unmount
  useEffect(() => {
    return () => {
        if (sourceRef.current) {
            sourceRef.current.disconnect();
        }
        if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
            audioContextRef.current.close();
        }
    };
  }, []);

  useEffect(() => {
    if (!canvasRef.current) return;
    
    let analyser = externalAnalyser;

    // Setup internal analyser if stream provided and no external analyser
    if (stream && !externalAnalyser && isActive) {
      if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
         const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
         audioContextRef.current = new AudioContextClass();
      }
      const ctx = audioContextRef.current;
      
      if (ctx.state === 'suspended') {
        ctx.resume();
      }

      if (!internalAnalyserRef.current) {
        internalAnalyserRef.current = ctx.createAnalyser();
        internalAnalyserRef.current.fftSize = 256;
        internalAnalyserRef.current.smoothingTimeConstant = 0.5;
      }
      analyser = internalAnalyserRef.current;

      if (sourceRef.current) {
        sourceRef.current.disconnect();
      }
      try {
        sourceRef.current = ctx.createMediaStreamSource(stream);
        sourceRef.current.connect(analyser);
      } catch (e) {
        console.error("Error connecting stream to visualizer", e);
      }
    }

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrame: number;

    const draw = () => {
      // Clear canvas
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (!isActive || !analyser) {
          // Draw a flat line or subtle pulse when inactive
          ctx.beginPath();
          ctx.strokeStyle = color;
          ctx.globalAlpha = 0.2;
          ctx.lineWidth = 2;
          ctx.moveTo(0, canvas.height / 2);
          ctx.lineTo(canvas.width, canvas.height / 2);
          ctx.stroke();
          return;
      }

      animationFrame = requestAnimationFrame(draw);
      
      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);
      analyser.getByteFrequencyData(dataArray);

      // Use only the lower half of the frequency spectrum for better visualization of voice
      const relevantDataLen = Math.floor(bufferLength * 0.75);
      const barWidth = (canvas.width / barCount);
      const step = Math.floor(relevantDataLen / barCount);

      for (let i = 0; i < barCount; i++) {
        let value = 0;
        for (let j = 0; j < step; j++) {
          value += dataArray[(i * step) + j];
        }
        value = value / step;
        
        // Scaling to make it look good
        const barHeight = Math.max(4, (value / 255) * canvas.height * 1.5);
        
        // Center the bars vertically
        const y = (canvas.height - barHeight) / 2;
        
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.8 + (value / 255) * 0.2; // Increase opacity with volume
        
        // Draw rounded bars
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
           ctx.roundRect(i * barWidth + 2, y, barWidth - 4, barHeight, 4);
        } else {
           ctx.fillRect(i * barWidth + 2, y, barWidth - 4, barHeight);
        }
        ctx.fill();
      }
    };

    draw();

    return () => {
      cancelAnimationFrame(animationFrame);
    };
  }, [stream, externalAnalyser, isActive, color, barCount]);

  return <canvas ref={canvasRef} width={400} height={height} className="w-full h-full" />;
};
