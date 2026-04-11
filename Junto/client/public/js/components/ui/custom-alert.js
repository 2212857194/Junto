// client/public/js/modules/ui/CustomAlert.js
if (!window.CustomAlert) {
  class CustomAlert {
    static showError(message, title = "خطأ") {
      return Swal.fire({
        icon: "error",
        title: title,
        text: message,
        confirmButtonText: "حسناً",
        confirmButtonColor: "#dc3545",
      });
    }

    static showSuccess(message, title = "تم") {
      return Swal.fire({
        icon: "success",
        title: title,
        text: message,
        confirmButtonText: "حسناً",
        confirmButtonColor: "#28a745",
      });
    }

    static showConfirm(message, title = "تأكيد") {
      return Swal.fire({
        title: title,
        text: message,
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "نعم",
        cancelButtonText: "لا",
        confirmButtonColor: "#3085d6",
        cancelButtonColor: "#d33",
      });
    }

    static showPrompt(message, title = "إدخال", inputLabel = "القيمة") {
      return Swal.fire({
        title: title,
        text: message,
        input: "text",
        inputLabel: inputLabel,
        showCancelButton: true,
        confirmButtonText: "موافق",
        cancelButtonText: "إلغاء",
        confirmButtonColor: "#3085d6",
        cancelButtonColor: "#d33",
      });
    }

    static showLoading(message = "جاري المعالجة...") {
      return Swal.fire({
        title: message,
        allowOutsideClick: false,
        didOpen: () => {
          Swal.showLoading();
        },
      });
    }

    static close() {
      Swal.close();
    }
  }

  // جعل الفئة متاحة عالمياً
  window.CustomAlert = CustomAlert;
}
