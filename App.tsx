
import React, { useState } from 'react';
import { LiveSession } from './components/LiveSession';

export type Preset = 'nur' | 'master';

const PRESETS: { id: Preset; name: string; subtitle: string; icon: string; desc: string; features: string[] }[] = [
  {
    id: 'nur',
    name: 'Nur Reciter',
    subtitle: 'AI-Powered Recitation',
    icon: '📖',
    desc: 'Nur recites the Holy Quran with perfect Arabic Tajweed and engages you with meaningful English conversation.',
    features: ['AI Tajweed Voice', 'English Tafsir', 'Spiritual Dialogue'],
  },
  {
    id: 'master',
    name: 'Master Reciter',
    subtitle: 'Professional Qari Audio',
    icon: '🎙️',
    desc: 'Listen to world-renowned Qaris recite with pristine clarity. Supports verse-by-verse and word-by-word playback.',
    features: ['Abu Bakr Ash-Shatri', 'Khalifa Al Tunaiji', 'Husary Muallim'],
  },
];

const App: React.FC = () => {
  const [isStarted, setIsStarted] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState<Preset>('nur');

  return (
    <div className="flex flex-col min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-slate-900 via-[#0a0a0c] to-black">
      <header className="px-6 py-5 flex items-center justify-between glass sticky top-0 z-50 border-b border-white/5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-emerald-600/20 border border-emerald-500/30 rounded-xl flex items-center justify-center backdrop-blur-md">
            <span className="text-emerald-400 text-2xl font-arabic pt-1">ن</span>
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-emerald-50">Nur Reciter</h1>
            <p className="text-[10px] text-emerald-500/60 uppercase tracking-widest font-semibold">AI Quran Companion</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <span className="hidden sm:inline-flex items-center gap-2 text-xs font-medium text-emerald-400/80 bg-emerald-500/5 border border-emerald-500/10 px-3 py-1.5 rounded-full">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            Gemini 3.1 Live
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-5xl mx-auto w-full p-4 sm:p-6 lg:p-8 flex flex-col">
        {!isStarted ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center space-y-10 py-12 animate-in fade-in duration-700">
            <div className="relative group cursor-pointer" onClick={() => setIsStarted(true)}>
              <div className="absolute -inset-8 bg-emerald-500/20 blur-3xl rounded-full opacity-50 group-hover:opacity-75 transition-opacity duration-500"></div>
              <div className="relative w-48 h-48 sm:w-56 sm:h-56 rounded-full overflow-hidden border border-emerald-500/30 shadow-2xl flex items-center justify-center bg-slate-900/50 backdrop-blur-sm group-hover:scale-105 transition-transform duration-500">
                <div className="absolute inset-0 opacity-10" style={{backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='20' height='20' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M0 10 L10 0 L20 10 L10 20Z' fill='none' stroke='%23fff' stroke-width='0.5'/%3E%3C/svg%3E\")", backgroundSize: '20px 20px'}}></div>
                <span className="text-8xl sm:text-9xl group-hover:rotate-12 transition-transform duration-700">📖</span>
              </div>
              <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 bg-emerald-600 text-white text-xs font-bold px-3 py-1 rounded-full shadow-lg opacity-0 group-hover:opacity-100 transition-all duration-300">
                Click to Start
              </div>
            </div>
            
            <div className="max-w-2xl space-y-6">
              <h2 className="text-4xl sm:text-6xl font-bold text-white tracking-tight leading-tight">
                Recitation with <br/>
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-200">Soul & Meaning</span>
              </h2>
              <p className="text-slate-400 text-lg sm:text-xl leading-relaxed max-w-lg mx-auto">
                {PRESETS.find(p => p.id === selectedPreset)?.desc}
              </p>
            </div>

            <div className="flex items-center gap-4">
              {PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => setSelectedPreset(preset.id)}
                  className={`relative px-6 py-4 rounded-2xl border-2 transition-all duration-300 text-left w-56 ${
                    selectedPreset === preset.id
                      ? 'border-emerald-500 bg-emerald-500/10 shadow-[0_0_30px_-5px_rgba(16,185,129,0.2)]'
                      : 'border-white/10 bg-slate-800/30 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center gap-3 mb-2">
                    <span className="text-2xl">{preset.icon}</span>
                    <div>
                      <h3 className={`font-bold text-sm ${selectedPreset === preset.id ? 'text-emerald-300' : 'text-slate-300'}`}>
                        {preset.name}
                      </h3>
                      <p className="text-[10px] text-slate-500 uppercase tracking-wider">{preset.subtitle}</p>
                    </div>
                  </div>
                  <div className="space-y-1">
                    {preset.features.map((f, i) => (
                      <p key={i} className={`text-[11px] ${selectedPreset === preset.id ? 'text-emerald-400/70' : 'text-slate-500'}`}>
                        • {f}
                      </p>
                    ))}
                  </div>
                  {selectedPreset === preset.id && (
                    <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></div>
                  )}
                </button>
              ))}
            </div>

            <button
              onClick={() => setIsStarted(true)}
              className="group relative px-8 py-4 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-2xl transition-all hover:scale-105 shadow-[0_0_40px_-10px_rgba(16,185,129,0.3)] active:scale-95 text-lg overflow-hidden"
            >
              <span className="relative z-10 flex items-center gap-2">
                Start as {PRESETS.find(p => p.id === selectedPreset)?.name} <span className="group-hover:translate-x-1 transition-transform">→</span>
              </span>
              <div className="absolute inset-0 bg-gradient-to-r from-emerald-600 to-teal-500 opacity-0 group-hover:opacity-100 transition-opacity duration-300"></div>
            </button>
            
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full pt-8 max-w-4xl">
              {[
                { title: 'Tajweed', icon: '✨', desc: 'Accurate Arabic Recitation' },
                { title: 'Tafsir', icon: '📚', desc: 'English Meanings & Context' },
                { title: 'Companionship', icon: '🤝', desc: 'Respectful Dialogue' }
              ].map((item, i) => (
                <div key={i} className="glass p-5 rounded-2xl text-left hover:bg-white/5 transition-colors border border-white/5 group">
                  <span className="text-2xl mb-3 block group-hover:scale-110 transition-transform origin-left">{item.icon}</span>
                  <h3 className="font-semibold text-emerald-100 mb-1">{item.title}</h3>
                  <p className="text-sm text-slate-500 group-hover:text-slate-400 transition-colors">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <LiveSession preset={selectedPreset} />
        )}
      </main>

      <footer className="p-6 text-center text-slate-600 text-xs mt-auto">
        <p>© 2024 Nur Reciter • Built with Google Gemini 3.1 Flash</p>
      </footer>
    </div>
  );
};

export default App;
