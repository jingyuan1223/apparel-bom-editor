'use client';

import { useState, useEffect, useCallback } from 'react';

// --- 类型定义 ---
// 对应后端返回的物料列表项
interface Material {
  id: string;
  name: string;
  unit: string; // 例如: meter, piece, roll
}

// 对应用户选定的组件
interface Component {
  materialId: string;
  name: string; // 方便展示
  consumption: number; // 用量
  unit: string; // 方便展示
}

// 对应后端返回的最终成本结果
interface CostResult {
  material_cost: number;
  labor_cost: number;
  total_fob_cost: number;
}

// --- 主要组件 ---
export default function BOMEditor() {
  const BACKEND_URL = 'http://localhost:8000'; // FastAPI 地址

  // // --- Step 1 & 2 状态管理 ---
  // const [styleFit, setStyleFit] = useState<string>('Slim Fit');
  // const [materials, setMaterials] = useState<Material[]>([]); // 从后端加载的可用物料
  // const [components, setComponents] = useState<Component[]>([]); // 用户已添加的组件

  // --- 状态管理 ---
  const [availableFits, setAvailableFits] = useState<string[]>([]); // Step 1 可选项
  const [styleFit, setStyleFit] = useState<string>(''); // Step 1 选定值

  const [materials, setMaterials] = useState<Material[]>([]); // Step 2 可用物料
  const [components, setComponents] = useState<Component[]>([]); // Step 2 已选组件
  
  // --- Step 3 状态管理 ---
  const [costResult, setCostResult] = useState<CostResult | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // 1. 模拟加载初始物料列表
  useEffect(() => {
    // // 实际应用中：fetch(`${BACKEND_URL}/materials`)
    // // TODO: fetch from backend
    // const mockMaterials: Material[] = [
    //   { id: 'FAB001', name: 'Woven Cotton Denim', unit: 'meter' },
    //   { id: 'ZIP001', name: '#5 YKK Zipper', unit: 'piece' },
    //   { id: 'THD001', name: 'Polyester Thread', unit: 'roll' },
    // ];
    // setMaterials(mockMaterials);
    // // 默认添加主面料
    // setComponents([
    //     { materialId: 'FAB001', name: 'Woven Cotton Denim', consumption: 2.5, unit: 'meter' }
    // ]);

    // 异步函数：获取款式属性
    const fetchStyleAttributes = async () => {
        try {
            const response = await fetch(`${BACKEND_URL}/styles/attributes`);
            if (!response.ok) throw new Error('Failed to fetch style attributes');
            const data = await response.json();
            
            // 1. 设置可用的款式 Fit 列表
            if (data.fits && data.fits.length > 0) {
                setAvailableFits(data.fits);
                // 2. 默认选中第一个 Fit
                setStyleFit(data.fits[0]); 
            }
        } catch (e) {
            console.error("Error fetching style attributes:", e);
            setError("无法加载款式属性。请检查后端服务是否运行。");
        }
    };

    // 异步函数：获取物料库
    const fetchMaterials = async () => {
        try {
            const response = await fetch(`${BACKEND_URL}/materials`);
            if (!response.ok) throw new Error('Failed to fetch material library');
            const data: Material[] = await response.json();
            
            setMaterials(data);

            // 3. (可选) 默认添加主面料 (例如：第一个物料)
            if (data.length > 0) {
                const mainFabric = data[0];
                setComponents([{
                    materialId: mainFabric.id,
                    name: mainFabric.name,
                    consumption: 2.5, // 默认用量
                    unit: mainFabric.unit,
                }]);
            }
        } catch (e) {
            console.error("Error fetching materials:", e);
            setError("无法加载物料库。请检查后端服务是否运行。");
        }
    };

    fetchStyleAttributes();
    fetchMaterials();
  }, []);
  
  // 2. 组件操作逻辑
  const handleAddComponent = (materialId: string, consumption: number) => {
    const selected = materials.find(m => m.id === materialId);
    if (selected) {
      setComponents([
        ...components,
        {
          materialId,
          name: selected.name,
          consumption: consumption,
          unit: selected.unit,
        },
      ]);
    }
  };

  const handleUpdateConsumption = (index: number, value: number) => {
    const newComponents = [...components];
    newComponents[index].consumption = value;
    setComponents(newComponents);
  };
  
  // 3. 成本计算逻辑 (调用后端 API)
  const calculateCost = useCallback(async () => {
    setLoading(true);
    setError(null);
    setCostResult(null);

    const payload = {
      style_fit: styleFit,
      components: components.map(c => ({
        material_id: c.materialId,
        consumption: c.consumption,
      })),
      factory_id: 'FACTORY_A', // 模拟选择工厂
    };

    try {
      const response = await fetch(`${BACKEND_URL}/cost/calculate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const result: CostResult = await response.json();
      setCostResult(result);
    } catch (e) {
      setError(`Calculation failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setLoading(false);
    }
  }, [styleFit, components]);


  // --- 渲染逻辑 ---

  // 辅助函数: 格式化货币
  const formatCurrency = (amount: number) => 
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);


  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <h1 className="text-4xl font-bold text-indigo-700 mb-8">
        🧵 Apparel BOM Editor & Cost Calculator
      </h1>

      {/* 全局错误提示 */}
      {error && (
        <div className="mb-4 p-4 bg-red-100 border border-red-400 text-red-700 rounded-lg" role="alert">
            <p className="font-bold">Error:</p>
            <p>{error}</p>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* === 左侧：Step 1 & 2 输入 === */}
        <div className="lg:col-span-2 space-y-8">

          {/* Step 1: Define Cut of Style (使用 availableFits) */}
          <section className="bg-white p-6 rounded-lg shadow-md border-t-4 border-indigo-500">
            <h2 className="text-2xl font-semibold text-gray-800 mb-4">1. Define Cut of Style</h2>
            <label className="block mb-2 text-sm font-medium text-gray-700">Style Fit:</label>
            <select
              className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm rounded-md"
              value={styleFit}
              onChange={(e) => setStyleFit(e.target.value)}
              disabled={availableFits.length === 0} // 数据未加载时禁用
            >
              {availableFits.length === 0 && <option>Loading Fits...</option>}
              {availableFits.map((fit) => (
                <option key={fit} value={fit}>{fit}</option>
              ))}
            </select>
          </section>

          {/* Step 2: Define Components */}
          <section className="bg-white p-6 rounded-lg shadow-md border-t-4 border-indigo-500">
            <h2 className="text-2xl font-semibold text-gray-800 mb-4">2. Define Components</h2>
            
            {/* 当前组件列表 */}
            <div className="mb-4">
                <h3 className="text-lg font-medium mb-2">Current BOM Items:</h3>
                <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                        <tr>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Component</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Consumption</th>
                            <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Unit</th>
                        </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                        {components.map((comp, index) => (
                            <tr key={index}>
                                <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{comp.name}</td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                    <input
                                        type="number"
                                        step="0.1"
                                        min="0"
                                        value={comp.consumption}
                                        onChange={(e) => handleUpdateConsumption(index, parseFloat(e.target.value))}
                                        className="w-20 border border-gray-300 rounded-md p-1 text-sm"
                                    />
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{comp.unit}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* 添加新组件表单 */}
            <div className="flex space-x-2 pt-4 border-t">
                <select
                    id="new-material"
                    className="flex-grow pl-3 pr-10 py-2 text-base border-gray-300 rounded-md"
                    disabled={materials.length === 0} // 数据未加载时禁用
                >
                    {materials.length === 0 && <option>Loading Materials...</option>}
                    {materials.map(m => (
                        <option key={m.id} value={m.id}>{m.name} ({m.unit})</option>
                    ))}
                </select>
                <input
                    id="new-consumption"
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="Consumption"
                    className="w-32 border border-gray-300 rounded-md p-2 text-sm"
                />
                <button
                    onClick={() => {
                        const matSelect = document.getElementById('new-material') as HTMLSelectElement;
                        const consInput = document.getElementById('new-consumption') as HTMLInputElement;
                        if (matSelect.value && parseFloat(consInput.value) > 0) {
                            handleAddComponent(matSelect.value, parseFloat(consInput.value));
                            consInput.value = ''; // 清空输入
                        }
                    }}
                    className="px-4 py-2 bg-green-600 text-white text-sm font-medium rounded-md hover:bg-green-700"
                >
                    Add Component
                </button>
            </div>
          </section>
        </div>

        {/* === 右侧：Step 3 计算与结果 === */}
        <div className="lg:col-span-1">
          <section className="sticky top-8 bg-indigo-600 text-white p-6 rounded-lg shadow-xl">
            <h2 className="text-2xl font-semibold mb-4">3. Define Cost & Calculate</h2>
            
            <button
              onClick={calculateCost}
              disabled={loading || components.length === 0}
              className={`w-full py-3 text-lg font-bold rounded-md transition duration-150 ${
                loading || components.length === 0
                  ? 'bg-indigo-400 cursor-not-allowed'
                  : 'bg-yellow-400 text-indigo-900 hover:bg-yellow-300 shadow-lg'
              }`}
            >
              {loading ? 'Calculating...' : 'Calculate Ex-Factory Cost'}
            </button>

            {error && (
              <p className="mt-4 p-3 bg-red-100 text-red-700 rounded-md text-sm">{error}</p>
            )}

            {/* 结果展示区 */}
            {costResult && (
              <div className="mt-6 pt-4 border-t border-indigo-400 space-y-3">
                <h3 className="text-xl font-bold mb-2">💰 Final Cost Breakdown</h3>
                <div className="flex justify-between">
                  <span>Material & Trims Cost:</span>
                  <span className="font-semibold">{formatCurrency(costResult.material_cost)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Labor & Overhead Cost:</span>
                  <span className="font-semibold">{formatCurrency(costResult.labor_cost)}</span>
                </div>
                <div className="h-px bg-indigo-400 my-2"></div>
                <div className="flex justify-between text-2xl font-extrabold text-yellow-300">
                  <span>Total FOB Cost:</span>
                  <span>{formatCurrency(costResult.total_fob_cost)}</span>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}