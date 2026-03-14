import { useState } from 'react'
import TodoApp from './TodoApp'
import './index.css'

function App() {
  const [hasProceeded, setHasProceeded] = useState(false)

  if (!hasProceeded) {
    return (
      <div
        className="min-h-screen w-full flex items-center justify-center px-4"
        style={{
          background: 'linear-gradient(135deg, #fce4f0 0%, #fff5f9 50%, #e6f3ff 100%)',
        }}
      >
        <div className="text-center max-w-md">
          {/* Pinky Character */}
          <div className="mb-8 flex justify-center">
            <img
              src="/pinky.png"
              alt="Pinky"
              className="w-48 h-48 object-contain drop-shadow-2xl animate-bounce"
              style={{
                filter: 'drop-shadow(0 16px 48px rgba(255, 143, 179, 0.3))',
              }}
            />
          </div>

          {/* Greeting */}
          <h1
            className="text-5xl font-bold mb-4"
            style={{ color: '#ff8fb3' }}
          >
            Hey there!
          </h1>

          {/* Character Name */}
          <p className="text-2xl font-semibold text-gray-700 mb-2">
            I'm Pinky 💕
          </p>

          {/* Welcoming Message */}
          <p className="text-gray-600 text-lg mb-8 leading-relaxed">
            Welcome to your cute task management companion! 🐾 Let's make your productivity fun and colorful. Ready to get started?
          </p>

          {/* Proceed Button */}
          <button
            onClick={() => setHasProceeded(true)}
            className="px-8 py-4 rounded-full font-bold text-white text-lg transition-all duration-200 hover:shadow-lg hover:scale-105 active:scale-95"
            style={{
              background: 'linear-gradient(135deg, #ff8fb3, #fca5d0)',
              boxShadow: '0 12px 32px rgba(255, 143, 179, 0.2)',
            }}
          >
            Proceed to Dashboard ✨
          </button>

          {/* Footer Message */}
          <p className="text-gray-500 text-sm mt-8">
            Let's make your tasks amazing together! 🎀
          </p>
        </div>
      </div>
    )
  }

  return <TodoApp />
}

export default App
