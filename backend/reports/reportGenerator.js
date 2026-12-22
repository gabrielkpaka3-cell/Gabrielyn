"use strict";

const PDFDocument = require("pdfkit");
const ExcelJS = require("exceljs");

// ==========================================
// GABRIELYN D.T. FINANCIAL SYSTEM
// FINANCIAL REPORT GENERATOR
// ==========================================


// ==========================================
// FORMAT MONEY
// ==========================================

function formatMoney(amount, currency) {
    const symbol = currency === "USD" ? "$" : "L$";

    return symbol + Number(amount || 0).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}


// ==========================================
// CALCULATE FINANCIAL SUMMARY
// ==========================================

function calculateSummary(rows) {

    const summary = {
        USD: {
            income: 0,
            expenses: 0,
            transactions: 0
        },

        LRD: {
            income: 0,
            expenses: 0,
            transactions: 0
        }
    };

    if (!Array.isArray(rows)) {
        throw new Error("Invalid financial report data.");
    }

    rows.forEach(row => {

        const currency = row.currency;
        const type = row.transaction_type;
        const amount = Number(row.total_amount || 0);

        if (!summary[currency]) {
            return;
        }

        if (type === "INCOME") {
            summary[currency].income += amount;
        }

        if (type === "APPROVED_EXPENSE") {
            summary[currency].expenses += amount;
        }

        summary[currency].transactions += Number(
            row.transaction_count || 0
        );

    });

    return summary;
}


// ==========================================
// GET ACCOUNT BALANCES
// ==========================================

function calculateBalances(accounts) {

    const balances = {
        USD: {
            opening: 0,
            current: 0
        },

        LRD: {
            opening: 0,
            current: 0
        }
    };

    if (!Array.isArray(accounts)) {
        throw new Error("Invalid account balance data.");
    }

    accounts.forEach(account => {

        if (!balances[account.currency]) {
            return;
        }

        balances[account.currency].opening =
            Number(account.opening_balance || 0);

        balances[account.currency].current =
            Number(account.current_balance || 0);

    });

    return balances;
}


// ==========================================
// GENERATE PDF REPORT
// ==========================================

async function generatePDF(
    res,
    rows,
    accounts,
    startDate,
    endDate
) {

    let doc;

    try {

        const summary = calculateSummary(rows);
        const balances = calculateBalances(accounts);

        doc = new PDFDocument({
            size: "A4",
            margin: 50
        });

        // PDF RESPONSE HEADERS

        res.setHeader(
            "Content-Type",
            "application/pdf"
        );

        res.setHeader(
            "Content-Disposition",
            "attachment; filename=Gabrielyn-Financial-Report-" +
            startDate + "-to-" + endDate + ".pdf"
        );

        // PDF STREAM ERROR HANDLING

        doc.on("error", error => {

            console.error("PDF STREAM ERROR:", error);

            if (!res.headersSent) {
                res.status(500).end(
                    "Unable to generate PDF report."
                );
            } else {
                res.destroy(error);
            }

        });

        doc.pipe(res);


        // ======================================
        // COMPANY NAME
        // ======================================

        doc
            .fontSize(20)
            .fillColor("#850d16")
            .text("GABRIELYN D.T.", {
                align: "center"
            });

        doc
            .fontSize(14)
            .fillColor("#333333")
            .text("FINANCIAL SYSTEM", {
                align: "center"
            });

        doc.moveDown();


        // ======================================
        // REPORT TITLE
        // ======================================

        doc
            .fontSize(16)
            .fillColor("#850d16")
            .text("FINANCIAL REPORT", {
                align: "center"
            });

        doc.moveDown(2);


        // ======================================
        // REPORT INFORMATION
        // ======================================

        doc
            .fontSize(10)
            .fillColor("#000000")
            .text(
                "Reporting Period: " +
                startDate + " to " + endDate
            );

        doc.text(
            "Generated: " + new Date().toLocaleString()
        );

        doc.moveDown(2);


        // ======================================
        // FINANCIAL SUMMARY
        // ======================================

        doc
            .fontSize(14)
            .fillColor("#850d16")
            .text("FINANCIAL SUMMARY");

        doc.moveDown();


        // ======================================
        // USD SUMMARY
        // ======================================

        doc
            .fontSize(12)
            .fillColor("#000000")
            .text("US DOLLAR (USD)");

        doc.fontSize(10);

        doc.text(
            "Opening Balance: " +
            formatMoney(balances.USD.opening, "USD")
        );

        doc.text(
            "Current Balance: " +
            formatMoney(balances.USD.current, "USD")
        );

        doc.text(
            "Total Money Received: " +
            formatMoney(summary.USD.income, "USD")
        );

        doc.text(
            "Total Money Used: " +
            formatMoney(summary.USD.expenses, "USD")
        );

        doc.text(
            "Net Movement: " +
            formatMoney(
                summary.USD.income - summary.USD.expenses,
                "USD"
            )
        );

        doc.text(
            "Transactions: " + summary.USD.transactions
        );

        doc.moveDown(2);


        // ======================================
        // LRD SUMMARY
        // ======================================

        doc
            .fontSize(12)
            .fillColor("#000000")
            .text("LIBERIAN DOLLAR (LRD)");

        doc.fontSize(10);

        doc.text(
            "Opening Balance: " +
            formatMoney(balances.LRD.opening, "LRD")
        );

        doc.text(
            "Current Balance: " +
            formatMoney(balances.LRD.current, "LRD")
        );

        doc.text(
            "Total Money Received: " +
            formatMoney(summary.LRD.income, "LRD")
        );

        doc.text(
            "Total Money Used: " +
            formatMoney(summary.LRD.expenses, "LRD")
        );

        doc.text(
            "Net Movement: " +
            formatMoney(
                summary.LRD.income - summary.LRD.expenses,
                "LRD"
            )
        );

        doc.text(
            "Transactions: " + summary.LRD.transactions
        );

        doc.moveDown(3);


        // ======================================
        // FOOTER
        // ======================================

        doc
            .fontSize(9)
            .fillColor("#666666")
            .text(
                "This report includes approved, non-reversed financial transactions only.",
                {
                    align: "center"
                }
            );

        doc.end();

    } catch (error) {

        console.error("PDF GENERATION ERROR:", error);

        if (doc && !doc.destroyed) {
            doc.destroy();
        }

        if (!res.headersSent && !res.destroyed) {

            res.status(500).json({
                success: false,
                message: "Unable to generate PDF report."
            });

        }

    }

}


// ==========================================
// GENERATE EXCEL REPORT
// ==========================================

async function generateExcel(
    res,
    rows,
    accounts,
    startDate,
    endDate
) {

    try {

        const summary = calculateSummary(rows);
        const balances = calculateBalances(accounts);

        const workbook = new ExcelJS.Workbook();

        workbook.creator = "GABRIELYN D.T. FINANCIAL SYSTEM";
        workbook.created = new Date();

        const worksheet = workbook.addWorksheet(
            "Financial Report"
        );


        // ======================================
        // COMPANY TITLE
        // ======================================

        worksheet.mergeCells("A1:F1");

        worksheet.getCell("A1").value =
            "GABRIELYN D.T. FINANCIAL SYSTEM";

        worksheet.getCell("A1").font = {
            bold: true,
            size: 18,
            color: {
                argb: "FFFFFFFF"
            }
        };

        worksheet.getCell("A1").alignment = {
            horizontal: "center",
            vertical: "middle"
        };

        worksheet.getCell("A1").fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: {
                argb: "FF850D16"
            }
        };

        worksheet.getRow(1).height = 30;


        // ======================================
        // REPORT TITLE
        // ======================================

        worksheet.mergeCells("A2:F2");

        worksheet.getCell("A2").value =
            "FINANCIAL REPORT";

        worksheet.getCell("A2").font = {
            bold: true,
            size: 14
        };

        worksheet.getCell("A2").alignment = {
            horizontal: "center"
        };


        // ======================================
        // REPORT INFORMATION
        // ======================================

        worksheet.addRow([]);

        worksheet.addRow([
            "Reporting Period",
            startDate + " to " + endDate
        ]);

        worksheet.addRow([
            "Generated",
            new Date().toLocaleString()
        ]);

        worksheet.addRow([]);


        // ======================================
        // FINANCIAL SUMMARY HEADER
        // ======================================

        const header = worksheet.addRow([
            "Currency",
            "Opening Balance",
            "Current Balance",
            "Money Received",
            "Money Used",
            "Net Movement"
        ]);

        header.font = {
            bold: true,
            color: {
                argb: "FFFFFFFF"
            }
        };

        header.alignment = {
            horizontal: "center",
            vertical: "middle"
        };

        header.eachCell(cell => {

            cell.fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: {
                    argb: "FF850D16"
                }
            };

        });


        // ======================================
        // USD SUMMARY
        // ======================================

        worksheet.addRow([
            "USD",
            balances.USD.opening,
            balances.USD.current,
            summary.USD.income,
            summary.USD.expenses,
            summary.USD.income - summary.USD.expenses
        ]);


        // ======================================
        // LRD SUMMARY
        // ======================================

        worksheet.addRow([
            "LRD",
            balances.LRD.opening,
            balances.LRD.current,
            summary.LRD.income,
            summary.LRD.expenses,
            summary.LRD.income - summary.LRD.expenses
        ]);

        worksheet.addRow([]);


        // ======================================
        // TRANSACTION COUNTS
        // ======================================

        worksheet.addRow([
            "USD Transactions",
            summary.USD.transactions
        ]);

        worksheet.addRow([
            "LRD Transactions",
            summary.LRD.transactions
        ]);

        worksheet.addRow([]);


        // ======================================
        // REPORT NOTE
        // ======================================

        worksheet.addRow([
            "Report Note",
            "Opening and current balances are taken directly from currency_accounts. Transaction totals cover the selected reporting period."
        ]);


        // ======================================
        // COLUMN WIDTHS
        // ======================================

        worksheet.columns = [
            { width: 25 },
            { width: 22 },
            { width: 22 },
            { width: 22 },
            { width: 22 },
            { width: 22 }
        ];


        // ======================================
        // NUMBER FORMATTING
        // ======================================

        for (let column = 2; column <= 6; column++) {

            worksheet.getColumn(column).numFmt =
                '#,##0.00;[Red]-#,##0.00';

        }


        // ======================================
        // TABLE BORDERS
        // ======================================

        worksheet.eachRow(row => {

            row.eachCell(cell => {

                cell.border = {
                    bottom: {
                        style: "thin",
                        color: {
                            argb: "FFE0E0E0"
                        }
                    }
                };

            });

        });


        // ======================================
        // EXCEL RESPONSE HEADERS
        // ======================================

        res.setHeader(
            "Content-Type",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        );

        res.setHeader(
            "Content-Disposition",
            "attachment; filename=Gabrielyn-Financial-Report-" +
            startDate + "-to-" + endDate + ".xlsx"
        );


        // ======================================
        // SEND EXCEL FILE
        // ======================================

        await workbook.xlsx.write(res);

        res.end();

    } catch (error) {

        console.error("EXCEL GENERATION ERROR:", error);

        if (!res.headersSent && !res.destroyed) {

            res.status(500).json({
                success: false,
                message: "Unable to generate Excel report."
            });

        }

    }

}


// ==========================================
// EXPORT FUNCTIONS
// ==========================================

module.exports = {
    generatePDF,
    generateExcel
};