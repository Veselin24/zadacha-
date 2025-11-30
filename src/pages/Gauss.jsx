import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Copy, RefreshCw, Trash2, Calculator, Settings } from 'lucide-react'; // Assuming you can use lucide-react, or replace with text/emoji

const Gauss = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  // --- STATE ---
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  const [matrix, setMatrix] = useState(createEmptyMatrix(3, 3));
  
  // Settings
  const [isRREF, setIsRREF] = useState(false); // Toggle between REF and RREF
  
  // Results
  const [resultMatrix, setResultMatrix] = useState(null);
  const [matrixProperties, setMatrixProperties] = useState(null); // Rank, Det
  const [steps, setSteps] = useState([]); // Now stores objects: { text, snapshot }
  const [error, setError] = useState('');

  // --- HELPERS ---
  function createEmptyMatrix(r, c) {
    return Array.from({ length: r }, () => Array(c).fill(''));
  }

  // Handle number formatting to avoid -0 or 0.99999999
  const formatNumber = (num) => {
    const val = Number(num);
    if (Math.abs(val) < 1e-10) return 0; // Clean pure zeros
    return parseFloat(val.toFixed(4));   // Limit decimals
  };

  // --- HANDLERS ---
  const handleResize = (newRows, newCols) => {
    const r = Math.max(1, Math.min(8, Number(newRows) || 1)); // Cap at 8 for UI sanity
    const c = Math.max(1, Math.min(8, Number(newCols) || 1));
    setRows(r);
    setCols(c);

    setMatrix((prev) => {
      const next = createEmptyMatrix(r, c);
      for (let i = 0; i < Math.min(r, prev.length); i++) {
        for (let j = 0; j < Math.min(c, prev[0].length); j++) {
          next[i][j] = prev[i][j];
        }
      }
      return next;
    });
    clearResults();
  };

  const handleCellChange = (rIndex, cIndex, value) => {
    setMatrix((prev) => {
      const copy = prev.map((row) => [...row]);
      copy[rIndex][cIndex] = value;
      return copy;
    });
    clearResults();
  };

  const clearResults = () => {
    setResultMatrix(null);
    setSteps([]);
    setMatrixProperties(null);
    setError('');
  };

  const handleReset = () => {
    setMatrix(createEmptyMatrix(rows, cols));
    clearResults();
  };

  const handleRandomFill = () => {
    const newMat = matrix.map(row => 
      row.map(() => Math.floor(Math.random() * 20) - 10) // Random ints between -10 and 10
    );
    setMatrix(newMat);
    clearResults();
  };

  const copyToClipboard = () => {
    if (!resultMatrix) return;
    const text = resultMatrix.map(row => row.map(v => formatNumber(v)).join('\t')).join('\n');
    navigator.clipboard.writeText(text);
    alert('Матрицата е копирана!');
  };

  // --- CORE ALGORITHM ---
  const handleCalculate = () => {
    clearResults();
    try {
      const EPS = 1e-10;
      // Convert inputs to numbers
      let M = matrix.map((row) =>
        row.map((val) => {
          const num = Number(val);
          return isNaN(num) ? 0 : num;
        })
      );

      const timeline = []; // Stores step objects
      const r = rows;
      const c = cols;
      let detMultiplier = 1; // Track swaps and scaling for determinant
      let swapCount = 0;

      const recordStep = (description, currentMatrix) => {
        // Create a deep copy for the snapshot
        timeline.push({
          description,
          snapshot: currentMatrix.map(row => [...row])
        });
      };

      recordStep('Начално състояние', M);

      let pivotRow = 0;
      for (let col = 0; col < c && pivotRow < r; col++) {
        // 1. Find best pivot
        let maxRow = pivotRow;
        let maxVal = Math.abs(M[pivotRow][col]);

        for (let i = pivotRow + 1; i < r; i++) {
          if (Math.abs(M[i][col]) > maxVal) {
            maxVal = Math.abs(M[i][col]);
            maxRow = i;
          }
        }

        if (maxVal < EPS) {
          continue; // Column is zero, move to next col
        }

        // 2. Swap Rows
        if (maxRow !== pivotRow) {
          [M[pivotRow], M[maxRow]] = [M[maxRow], M[pivotRow]];
          swapCount++;
          recordStep(`Разменяме R${pivotRow + 1} и R${maxRow + 1}`, M);
        }

        // 3. For RREF: Normalize Pivot to 1
        // Note: For pure Gaussian (REF), we don't strictly need to make pivot 1, 
        // but it simplifies calculations. However, standard Gauss usually just eliminates below.
        // To support both, if RREF is on, we divide. If REF, we usually just eliminate.
        // Let's stick to standard elimination below pivot first.

        // Eliminate rows BELOW pivot
        for (let i = pivotRow + 1; i < r; i++) {
          const factor = M[i][col] / M[pivotRow][col];
          if (Math.abs(factor) > EPS) {
            for (let j = col; j < c; j++) {
              M[i][j] -= factor * M[pivotRow][j];
            }
            // Force zero to clean float errors
            M[i][col] = 0; 
            recordStep(`R${i + 1} = R${i + 1} - (${formatNumber(factor)}) · R${pivotRow + 1}`, M);
          }
        }

        pivotRow++;
      }

      // --- CALCULATE DETERMINANT (Before RREF changes it) ---
      let det = 0;
      if (rows === cols) {
        det = 1;
        for (let i = 0; i < rows; i++) {
          det *= M[i][i];
        }
        // Adjust for swaps
        if (swapCount % 2 !== 0) det *= -1;
      }

      // --- RREF PHASE (Gauss-Jordan) ---
      if (isRREF) {
        // Work bottom-up
        for (let i = r - 1; i >= 0; i--) {
          // Find pivot in this row
          let pivotCol = -1;
          for (let j = 0; j < c; j++) {
            if (Math.abs(M[i][j]) > EPS) {
              pivotCol = j;
              break;
            }
          }

          if (pivotCol !== -1) {
            const pivotVal = M[i][pivotCol];
            
            // Normalize row to make pivot 1
            if (Math.abs(pivotVal - 1) > EPS) {
              for (let j = pivotCol; j < c; j++) {
                M[i][j] /= pivotVal;
              }
              recordStep(`Нормализиране R${i+1} (делене на ${formatNumber(pivotVal)})`, M);
            }

            // Eliminate ABOVE
            for (let k = 0; k < i; k++) {
              const factor = M[k][pivotCol];
              if (Math.abs(factor) > EPS) {
                for (let j = pivotCol; j < c; j++) {
                  M[k][j] -= factor * M[i][j];
                }
                recordStep(`R${k+1} = R${k+1} - (${formatNumber(factor)}) · R${i+1}`, M);
              }
            }
          }
        }
      }

      // --- CALCULATE RANK ---
      let rank = 0;
      for (let i = 0; i < r; i++) {
        const isNonZero = M[i].some(val => Math.abs(val) > EPS);
        if (isNonZero) rank++;
      }

      setResultMatrix(M);
      setSteps(timeline);
      setMatrixProperties({
        rank: rank,
        determinant: (rows === cols) ? formatNumber(det) : 'N/A'
      });

    } catch (err) {
      console.error(err);
      setError('Възникна грешка при изчисленията.');
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-8 font-sans">
      {/* Header */}
      <button
        onClick={() => navigate(-1)}
        className="mb-6 flex items-center text-gray-500 hover:text-blue-600 transition-colors"
      >
        <ArrowLeft className="w-5 h-5 mr-2" />
        {t('back', { defaultValue: 'Назад' })}
      </button>

      <div className="text-center mb-10">
        <h1 className="text-4xl font-extrabold text-gray-900 dark:text-white mb-3 tracking-tight">
          Матричен Калкулатор
        </h1>
        <p className="text-gray-500 dark:text-gray-400">
          Гаусова елиминация, Определяне на Ранг, Детерминанта и RREF
        </p>
      </div>

      {/* Controls Bar */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 p-6 mb-8">
        <div className="flex flex-wrap items-end justify-center gap-6">
          
          {/* Dimensions */}
          <div className="flex gap-4">
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">Редове</label>
              <input
                type="number" value={rows} onChange={(e) => handleResize(e.target.value, cols)}
                className="w-20 p-2 text-center bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg font-semibold text-gray-800 dark:text-white"
              />
            </div>
            <div className="flex items-end text-gray-400 pb-2">✕</div>
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">Колони</label>
              <input
                type="number" value={cols} onChange={(e) => handleResize(rows, e.target.value)}
                className="w-20 p-2 text-center bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-lg font-semibold text-gray-800 dark:text-white"
              />
            </div>
          </div>

          <div className="w-px h-12 bg-gray-200 dark:bg-gray-700 hidden md:block"></div>

          {/* Actions */}
          <div className="flex gap-3">
            <button onClick={handleRandomFill} className="flex items-center gap-2 px-4 py-2 bg-purple-50 text-purple-700 hover:bg-purple-100 rounded-lg border border-purple-200 transition-colors text-sm font-medium">
              <RefreshCw className="w-4 h-4" /> Случайна
            </button>
            <button onClick={handleReset} className="flex items-center gap-2 px-4 py-2 bg-red-50 text-red-700 hover:bg-red-100 rounded-lg border border-red-200 transition-colors text-sm font-medium">
              <Trash2 className="w-4 h-4" /> Изчисти
            </button>
          </div>

          <div className="w-px h-12 bg-gray-200 dark:bg-gray-700 hidden md:block"></div>

          {/* Options */}
          <div className="flex items-center h-full pb-2">
             <label className="flex items-center cursor-pointer select-none">
                <div className="relative">
                  <input type="checkbox" className="sr-only" checked={isRREF} onChange={() => setIsRREF(!isRREF)} />
                  <div className={`block w-14 h-8 rounded-full transition-colors ${isRREF ? 'bg-blue-600' : 'bg-gray-300'}`}></div>
                  <div className={`absolute left-1 top-1 bg-white w-6 h-6 rounded-full transition-transform ${isRREF ? 'transform translate-x-6' : ''}`}></div>
                </div>
                <div className="ml-3 text-sm font-medium text-gray-700 dark:text-gray-300">
                  Gauss-Jordan (RREF)
                </div>
              </label>
          </div>
        </div>
      </div>

      {/* Input Matrix */}
      <div className="flex justify-center mb-8 overflow-x-auto">
        <div 
          className="grid gap-2 p-6 bg-gray-50 dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 shadow-inner"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(70px, 1fr))` }}
        >
          {matrix.map((rowArr, rIndex) =>
            rowArr.map((value, cIndex) => (
              <input
                key={`${rIndex}-${cIndex}`}
                type="number"
                value={value}
                placeholder="0"
                onChange={(e) => handleCellChange(rIndex, cIndex, e.target.value)}
                className="w-full h-12 text-center rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 focus:ring-2 focus:ring-blue-500 dark:text-white shadow-sm font-mono text-lg transition-shadow"
              />
            ))
          )}
        </div>
      </div>

      {/* Calculate Button */}
      <div className="flex justify-center mb-10">
        <button
          onClick={handleCalculate}
          className="flex items-center gap-2 px-8 py-4 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-full shadow-lg hover:shadow-blue-500/30 transition-all transform hover:-translate-y-1 text-lg"
        >
          <Calculator className="w-5 h-5" />
          {isRREF ? 'Изчисли (Gauss-Jordan)' : 'Изчисли (Gauss)'}
        </button>
      </div>

      {error && (
        <div className="p-4 bg-red-100 text-red-700 rounded-xl text-center mb-8 border border-red-200">
          {error}
        </div>
      )}

      {/* RESULTS SECTION */}
      {resultMatrix && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-fade-in-up">
          
          {/* Left Column: Properties & Result */}
          <div className="lg:col-span-5 space-y-6">
            
            {/* Properties Card */}
            <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-lg border border-gray-100 dark:border-gray-700">
              <h3 className="text-gray-500 dark:text-gray-400 text-xs font-bold uppercase tracking-wider mb-4">Свойства</h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-blue-50 dark:bg-blue-900/20 p-4 rounded-xl">
                  <div className="text-2xl font-bold text-blue-700 dark:text-blue-300">{matrixProperties.rank}</div>
                  <div className="text-sm text-blue-600 dark:text-blue-400 font-medium">Ранг (Rank)</div>
                </div>
                <div className="bg-emerald-50 dark:bg-emerald-900/20 p-4 rounded-xl">
                  <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-300">{matrixProperties.determinant}</div>
                  <div className="text-sm text-emerald-600 dark:text-emerald-400 font-medium">Детерминанта</div>
                </div>
              </div>
            </div>

            {/* Final Matrix Card */}
            <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-lg border border-gray-100 dark:border-gray-700 relative group">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-gray-500 dark:text-gray-400 text-xs font-bold uppercase tracking-wider">
                  {isRREF ? 'Редуцирана форма (RREF)' : 'Горно-триъгълна (REF)'}
                </h3>
                <button onClick={copyToClipboard} className="p-2 text-gray-400 hover:text-blue-600 transition-colors" title="Copy">
                  <Copy className="w-4 h-4" />
                </button>
              </div>
              
              <div className="overflow-x-auto">
                <table className="w-full border-collapse">
                  <tbody>
                    {resultMatrix.map((rowArr, rIndex) => (
                      <tr key={rIndex}>
                        <td className="w-2 border-l-2 border-t-2 border-b-2 border-black dark:border-white rounded-l-lg opacity-20"></td>
                        {rowArr.map((val, cIndex) => (
                          <td key={cIndex} className="p-3 text-center font-mono text-lg text-gray-800 dark:text-gray-200 min-w-[50px]">
                            {formatNumber(val)}
                          </td>
                        ))}
                        <td className="w-2 border-r-2 border-t-2 border-b-2 border-black dark:border-white rounded-r-lg opacity-20"></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Right Column: Visual Steps */}
          <div className="lg:col-span-7">
            <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg border border-gray-100 dark:border-gray-700 h-full flex flex-col max-h-[800px]">
              <div className="p-5 border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-800">
                <h3 className="text-gray-700 dark:text-gray-300 font-bold flex items-center gap-2">
                  <Settings className="w-4 h-4" /> Стъпки на решението
                </h3>
              </div>
              
              <div className="overflow-y-auto p-6 space-y-6 custom-scrollbar">
                {steps.map((step, idx) => (
                  <div key={idx} className="relative pl-8 border-l-2 border-gray-200 dark:border-gray-700 last:border-0 pb-6">
                    <div className="absolute -left-[9px] top-0 w-4 h-4 rounded-full bg-blue-100 dark:bg-blue-900 border-2 border-blue-500"></div>
                    
                    <div className="mb-3 text-sm font-semibold text-gray-700 dark:text-blue-300">
                      {step.description}
                    </div>

                    {/* Mini Matrix Snapshot */}
                    <div className="inline-block p-3 bg-gray-50 dark:bg-gray-900 rounded-lg border border-gray-200 dark:border-gray-700">
                      <div className="grid gap-x-4 gap-y-1" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
                        {step.snapshot.map((row, r) => 
                          row.map((val, c) => (
                            <div key={`${r}-${c}`} className={`text-center text-xs font-mono ${idx === steps.length - 1 ? 'font-bold text-black dark:text-white' : 'text-gray-500'}`}>
                              {formatNumber(val)}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

        </div>
      )}
    </div>
  );
};

export default Gauss;