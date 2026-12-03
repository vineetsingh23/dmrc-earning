// how to write a function that takes a number and add some text as suffix or prefix to it. prefix is a category and suffix is day time like morning, evening or night. M-morning, E-Evening

import { useState } from "react";

//  in a input cell when i type 80 before 10 pm it should show CC-80M and after 10 pm it should show CC-80E

export function tomNumberWithPrefixAndSuffix(
  tomNumber: string,
  currentTime: Date,
): string {
  const number = parseInt(tomNumber, 10);
  const prefix = number === 80 || number === 81 ? "CC" : "TOM";
  const hour = currentTime.getHours();
  let suffix = "";
  if (hour < 22) {
    suffix = "M";
  } else {
    suffix = "E";
  }
  return `${prefix}-${tomNumber}${suffix}`;
}

function Input () {
    const [tomNumber, setTomNumber] = useState("");

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setTomNumber(e.target.value);
    }

    const currentTime = new Date();
    const result = tomNumberWithPrefixAndSuffix(tomNumber, currentTime);

    return (
        <div>
            <input
                type="text"
                placeholder="Enter TOM number"
                value={tomNumber}
                onChange={handleInputChange}
            />
            <p>Result: {result}</p>
        </div>
    );  

}

function testTomNumberWithPrefixAndSuffix() {
  //   const testCases = [
  //     { tomNumber: '80', currentTime: new Date('2024-06-01T09:00:00'), expected: 'CC-80M' },
  //     { tomNumber: '80', currentTime: new Date('2024-06-01T22:00:00'), expected: 'CC-80E' },
  //     { tomNumber: '82', currentTime: new Date('2024-06-01T09:00:00'), expected: 'TOM-82M' },
  //     { tomNumber: '82', currentTime: new Date('2024-06-01T22:00:00'), expected: 'TOM-82E' },
  //   ];

  //     testCases.forEach(({ tomNumber, currentTime, expected }) => {
  //         const result = tomNumberWithPrefixAndSuffix(tomNumber, currentTime);
  //         console.assert(result === expected, `Test failed for tomNumber: ${tomNumber}, currentTime: ${currentTime}. Expected: ${expected}, but got: ${result}`);
  //     });

  return (
    <div>
        <h2>Test TOM Number with Prefix and Suffix</h2>
        <Input />
        <p>Type a TOM number (e.g., 80, 81, 82) in the input box above. The result will show the TOM number with the appropriate prefix and suffix based on the current time.</p>
        <p>Before 10 PM, it will show 'M' for morning, and after 10 PM, it will show 'E' for evening.</p>
      <p>Open the console to see the output.</p>
    </div>
  );
}

export default testTomNumberWithPrefixAndSuffix;
