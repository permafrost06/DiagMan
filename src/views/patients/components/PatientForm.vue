<script setup lang="ts">
import SimpleInput from "@/components/form/SimpleInput.vue";
import SimpleSelect from "@/components/form/SimpleSelect.vue";
import SimpleBlankInput from "@/components/form/SimpleBlankInput.vue";
import SInputAutocomplete from "@/components/form/SInputAutocomplete.vue";
import CheckBox from "@/components/form/CheckBox.vue";
import Loading from "@/Icons/Loading.vue";
import DatePicker from "@/components/form/DatePicker.vue";
import InputTestUnit from "./InputTestUnit.vue";
import { API_BASE, TMP_PIN_BYPASS_KEY } from "@/helpers/config";
import { fetchApi } from "@/helpers/http";
import { dmyToDate } from "@/helpers/utils";
import { onMounted, ref } from "vue";
import router from "@/router";
import HeaderSimple from "@/components/view/HeaderSimple.vue";

const props = defineProps<{
    toEdit?: Record<string, string>;
    headless?: boolean;
    onSuccess?: (
        row: Record<string, string>,
        msg: string,
        showInvoice: boolean
    ) => void;
}>();

const isPosting = ref<"add" | "draft" | boolean>(false);
const error = ref<string | null>(null);
const fieldErrors = ref<undefined | Record<string, string[]>>();
const message = ref<string | null>(null);
const total = ref<number>(0);
const discount = ref<number>(0);
const advance = ref<number>(0);
const invoice = ref<boolean>(props.toEdit ? false : true);

const complementary = ref<boolean>(false);
const selectedTest = ref<Record<string, string> | undefined>(
    props.toEdit?.tests?.[0] as any
);
const allTests = ref<Record<string, any>[]>([]);
const tests = ref<Record<string, any>[]>((props.toEdit?.tests as any) ?? []);

const refererValue = ref<string>("");

const calculateDeliveryDate = (type: string): Date => {
    const today = new Date();
    const daysToAdd = type === "histo" ? 6 : 4;
    return new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() + daysToAdd,
    );
};

const patientId = ref<string>(props.toEdit?.id ?? "");
const deliveryDate = ref<Date>(
    props.toEdit
        ? new Date(parseInt(props.toEdit.delivery_date))
        : calculateDeliveryDate("cyto"),
);

onMounted(async () => {
    window.scrollTo(0, 0);
    if (props.toEdit) {
        advance.value = (props.toEdit.advance as any) / 100;
        discount.value = (props.toEdit.discount as any) / 100;
        refererValue.value = props.toEdit.referer;
        complementary.value = !!props.toEdit.complementary;
        patientId.value = props.toEdit.id;
        // @ts-ignore
        total.value = props.toEdit.tests[0].price;
    } else {
        getAutoID({ target: { value: "cyto" } });
    }
    getAllTests();
});

const getAutoID = async (evt: any) => {
    const type = evt.target.value;
    const res = await fetchApi(API_BASE + "/patient-autoid?type=" + type);
    if (!res.success) {
        console.error(res.message);
        return;
    }
    patientId.value = res.data.id;
    deliveryDate.value = calculateDeliveryDate(type);
};

async function getAllTests() {
    const res = await fetchApi(API_BASE + "/misc?name=test");
    if (!res.success) {
        console.error(res.message);
        return;
    }
    const parsed: Array<any> = [];
    res.rows.forEach((row: any) => {
        try {
            const data = JSON.parse(row.data);
            data.id = row.id;
            parsed.push(data);
        } catch (_err) {
            console.error("Invalid test data:", row.data);
        }
    });
    allTests.value = parsed;
}

async function handleFormSubmit(evt: any) {
    const status = evt.submitter?.value === "draft" ? "draft" : "pending";
    const data = new FormData(evt.target);
    error.value = null;
    message.value = null;
    fieldErrors.value = undefined;

    const contact = data.get("contact")?.toString().trim() ?? "";
    data.set("contact", contact);
    if (contact.length > 11) {
        fieldErrors.value = {
            contact: ["Phone number must be 11 characters or fewer."],
        };
        return;
    }

    isPosting.value = evt.submitter?.value || true;
    data.append("status", props.toEdit?.status ?? status);

    ["entry_date", "sample_collection_date", "delivery_date"].forEach((df) => {
        const val = data.get(df)?.toString();
        if (!val || val.length < 10) {
            return;
        }
        data.delete(df);
        data.append(df, dmyToDate(val).toLocaleDateString());
    });

    if (data.has("id")) {
        data.set("id", data.get("id").trim());
    }

    const res = await fetchApi(evt.target.action, {
        method: "POST",
        body: data,
    });

    isPosting.value = false;
    if (res.success) {
        message.value = res.message!;
        if (props.onSuccess) {
            props.onSuccess(res.rows[0], res.message!, invoice.value);
        }
        if (invoice.value) {
            router
                .push({
                    name: "patients.invoice",
                    params: {
                        id: res.rows[0].id,
                    },
                })
                .then(() => {
                    localStorage.setItem(TMP_PIN_BYPASS_KEY, "1");
                    location.reload();
                });
            return;
        }
        if (res.data?.tests) {
            tests.value = res.data.tests;
        }
    } else {
        error.value = res.message;
        fieldErrors.value = res.field;
    }
}

const getRefererSearchUrl = () => API_BASE + `/misc?name=referer`;

const rmRefReqs = ref(new Set<string>());
const removeReferer = async (
    id: string,
    all: Record<string, string>[],
    cacheFilter: (filterFn: (val: any, key: any) => boolean) => void
) => {
    (document.querySelector(
        "input[name='referer']"
    ) as HTMLInputElement)!.focus();

    if (rmRefReqs.value.has(id)) {
        return;
    }
    rmRefReqs.value.add(id);
    const res = await fetchApi(API_BASE + `/misc/remove/` + id, {
        method: "POST",
    });
    rmRefReqs.value.delete(id);
    if (!res.success) {
        console.error(res.message || "Failed to remove referer!");
        return;
    }
    const idx = all.findIndex((v) => v.id == id);
    if (idx > -1) {
        all.splice(idx, 1);
    }
    (
        document.querySelector("input[name='referer']")! as HTMLInputElement
    ).focus();
    cacheFilter((val) => val.id !== id);
};

const onComplementaryChange = (evt: any) => {
    if (evt.target.checked) {
        total.value = 0;
        discount.value = 0;
        advance.value = 0;
    } else if (props.toEdit) {
        discount.value = parseInt(props.toEdit.discount) / 100;
        advance.value = parseInt(props.toEdit.advance) / 100;
        total.value = parseInt(selectedTest.value?.price || "0") || 0;
    }
};

const filterRefs = (all: Array<any>, search: string): Array<any> => {
    const matches: {
        row: Record<string, any>;
        weight: number;
    }[] = [];
    if (!search) {
        return all.slice(0, 5);
    }

    all.forEach((item) => {
        const match1 = item.data.toLowerCase().indexOf(search.toLowerCase());
        if (match1 > -1) {
            matches.push({
                row: item,
                weight: match1,
            });
        }
    });

    return matches
        .sort((a, b) => {
            if (a.weight > b.weight) {
                return 1;
            }
            if (b.weight > a.weight) {
                return -1;
            }
            return 0;
        })
        .slice(0, 5)
        .map((item) => item.row);
};

const onSelectionChange = (newValue: any) => {
    total.value = parseInt(newValue?.price || "0") || 0;
};
const onTestDelete = (id: string) => {
    allTests.value = allTests.value.filter((item) => item.id != id);
};
</script>
<template>
    <div class="add-patient-page">
        <HeaderSimple v-if="!headless" title="Add Patient"/>
        <div v-if="error" class="all-col form-alert error">
            {{ error }}
        </div>
        <div v-if="message" class="all-col form-alert success">
            {{ message }}
        </div>
        <form
            :action="`${API_BASE}/patients/${toEdit?.id ?? ''}`"
            method="POST"
            @submit.prevent="handleFormSubmit"
            :class="['add-patient', { slim: headless }]"
        >
            <div class="form-container">
                <h4 class="section-title all-col">Metadata</h4>
                <SimpleSelect
                    name="type"
                    label="Type"
                    :un-wrap="true"
                    :hint="fieldErrors?.type?.[0]"
                    :value="toEdit?.type || 'cyto'"
                    @input="getAutoID"
                >
                    <option value="cyto">Cytopathology</option>
                    <option value="histo">Histopathology</option>
                </SimpleSelect>
                <SimpleInput
                    name="id"
                    label="ID"
                    :un-wrap="true"
                    :hint="fieldErrors?.id?.[0]"
                    :value="patientId"
                />

                <input
                    type="hidden"
                    name="timestamp"
                    :value="toEdit?.timestamp"
                />

                <h4 class="section-title all-col">Patient Information</h4>

                <SimpleInput
                    name="name"
                    label="Name"
                    :un-wrap="true"
                    :hint="fieldErrors?.name?.[0]"
                    :value="toEdit?.name"
                />
                <SimpleBlankInput
                    label="Age"
                    :un-wrap="true"
                    :hint="fieldErrors?.age?.[0]"
                >
                    <div class="flex items-center">
                        <input
                            type="number"
                            name="age"
                            class="age-input arrow-hidden-input"
                            autocomplete="off"
                            :value="toEdit?.age"
                            step="0.01"
                        />
                        years
                    </div>
                </SimpleBlankInput>

                <SimpleBlankInput
                    label="Gender"
                    :un-wrap="true"
                    :hint="fieldErrors?.gender?.[0]"
                >
                    <div class="flex items-center">
                        <div class="flex items-center">
                            <input
                                type="radio"
                                name="gender"
                                id="gen-male"
                                value="male"
                                autocomplete="off"
                                :checked="toEdit?.gender === 'male'"
                            />
                            <label for="gen-male">Male</label>
                        </div>
                        <div class="flex items-center">
                            <input
                                type="radio"
                                name="gender"
                                id="gen-female"
                                value="female"
                                autocomplete="off"
                                :checked="toEdit?.gender === 'female'"
                            />
                            <label for="gen-female">Female</label>
                        </div>
                    </div>
                </SimpleBlankInput>
                <SimpleInput
                    name="contact"
                    label="Contact"
                    :un-wrap="true"
                    :hint="fieldErrors?.contact?.[0]"
                    :value="toEdit?.contact"
                />
                <SimpleInput
                    label="Specimen"
                    :un-wrap="true"
                    name="specimen"
                    :hint="fieldErrors?.specimen?.[0]"
                    :value="toEdit?.specimen"
                />
                <SInputAutocomplete
                    name="referer"
                    label="Referer"
                    :un-wrap="true"
                    :hint="fieldErrors?.referer?.[0]"
                    field-class="full-size"
                    :url="getRefererSearchUrl"
                    :cached-search="filterRefs"
                    v-model="refererValue"
                    v-slot="{ results, accept, filter }"
                >
                    <button
                        type="button"
                        :class="[
                            'referer-res-item',
                            { hidden: rmRefReqs.has(item.id) },
                        ]"
                        @click="() => accept(item.data)"
                        v-for="item in results"
                        :key="item.id"
                    >
                        <span>{{ item.data }}</span>
                        <span
                            class="remover"
                            @click.stop="
                                () => removeReferer(item.id, results, filter)
                            "
                            >{{ rmRefReqs.has(item.id) ? "o" : "x" }}</span
                        >
                    </button>
                </SInputAutocomplete>

                <h4 class="section-title all-col">Dates</h4>

                <SimpleBlankInput
                    label="Specimen Collection Date"
                    :un-wrap="true"
                    :hint="fieldErrors?.sample_collection_date?.[0]"
                >
                    <DatePicker
                        name="sample_collection_date"
                        class="date-input"
                        :value="
                            toEdit
                                ? new Date(
                                      parseInt(toEdit.sample_collection_date)
                                  )
                                : new Date()
                        "
                    />
                </SimpleBlankInput>
                <SimpleBlankInput
                    label="Specimen Receiving Date"
                    :un-wrap="true"
                    :hint="fieldErrors?.entry_date?.[0]"
                >
                    <DatePicker
                        name="entry_date"
                        class="date-input"
                        :value="
                            toEdit
                                ? new Date(parseInt(toEdit.entry_date))
                                : new Date()
                        "
                    />
                </SimpleBlankInput>
                <SimpleBlankInput
                    label="Report delivery date"
                    :un-wrap="true"
                    :hint="fieldErrors?.delivery_date?.[0]"
                >
                    <DatePicker
                        name="delivery_date"
                        class="date-input"
                        :value="deliveryDate"
                    />
                </SimpleBlankInput>

                <h4 class="section-title all-col">Tests</h4>
                <div class="all-col">
                    <div class="patient-tests-selector">
                        <div class="tests">
                            <InputTestUnit
                                v-model="selectedTest"
                                :tests="(allTests as any)"
                                :selected-tests="([selectedTest] as any)"
                                :is-complementary="complementary"
                                :on-delete="onTestDelete"
                                @update:model-value="onSelectionChange"
                            />
                        </div>
                        <div class="total">
                            <p>Subtotal</p>
                            <p>
                                {{
                                    complementary ? 0 : (total / 100).toFixed(2)
                                }}
                            </p>
                        </div>
                    </div>
                    <p v-if="fieldErrors?.tests" class="hint error">
                        {{ fieldErrors?.tests?.[0] }}
                    </p>
                </div>

                <h4 class="section-title all-col">Payment Information</h4>
                <SimpleBlankInput
                    label="Discount"
                    :un-wrap="true"
                    :hint="fieldErrors?.discount?.[0]"
                >
                    <div class="flex items-center gap-sm">
                        BDT
                         <input
                             type="number"
                             step="0.01"
                             class="amount-input arrow-hidden-input"
                             name="discount"
                             autocomplete="off"
                             v-model="discount"
                             @keydown.up.prevent
                             @keydown.down.prevent
                         />
                    </div>
                </SimpleBlankInput>
                <SimpleBlankInput label="Payable" :un-wrap="true">
                    <div class="flex items-center gap-sm">
                        BDT
                        <input
                            type="number"
                            step="0.01"
                            class="amount-input read-only"
                            readonly
                            autocomplete="off"
                            :value="complementary ? 0 : total / 100 - discount"
                        />
                    </div>
                </SimpleBlankInput>
                <SimpleBlankInput
                    label="Advance"
                    :un-wrap="true"
                    :hint="fieldErrors?.advance?.[0]"
                >
                    <div class="flex items-center gap-sm">
                        BDT
                         <input
                             type="number"
                             step="0.01"
                             class="amount-input arrow-hidden-input"
                             name="advance"
                             autocomplete="off"
                             v-model="advance"
                             @keydown.up.prevent
                             @keydown.down.prevent
                         />
                    </div>
                </SimpleBlankInput>
                <SimpleBlankInput label="Due" :un-wrap="true">
                    <div class="flex items-center gap-sm">
                        BDT
                        <input
                            readonly
                            type="number"
                            step="0.01"
                            class="amount-input read-only"
                            :value="
                                complementary
                                    ? 0
                                    : total / 100 - discount - advance
                            "
                        />
                    </div>
                </SimpleBlankInput>
                <div class="all-col">
                    <div class="complementary">
                        <CheckBox
                            label="Complementary"
                            v-model="complementary"
                            name="complementary"
                            value="1"
                            @input="onComplementaryChange"
                        />
                    </div>
                </div>

                <div class="all-col submit-area flex gap-sm" v-if="!headless">
                    <div class="flex gap-sm">
                        <button type="submit" value="add">
                            <Loading
                                v-if="isPosting === true || isPosting === 'add'"
                            />
                            {{ toEdit ? "Update" : "Add" }} Patient
                        </button>
                    </div>
                    <CheckBox label="Print invoice on save" v-model="invoice" />
                </div>
                <div v-else class="all-col headeless-button">
                    <button type="submit" value="add">
                        <Loading
                            v-if="isPosting === true || isPosting === 'add'"
                        />
                        {{ toEdit ? "Update" : "Add" }} Patient
                    </button>
                </div>
            </div>
        </form>
    </div>
</template>
<style lang="scss">
.add-patient-page {
    padding: 30px;
    height: 100%;
    display: flex;
    flex-flow: column;

    label {
        margin: 0;
    }

    form.add-patient {
        flex-grow: 1;
        display: grid;
        grid-template-columns: 1fr;
        padding-bottom: 40px;
        width: 60vw;
        margin-inline: auto;

        &.slim {
            width: 40vw;
        }

        input,
        select {
            max-width: 300px;
            padding: 3px 5px;

            &.full-size {
                max-width: none;
            }
        }

        input.date-input {
            max-width: 240px;
        }

        input.read-only {
            border: 0;
        }

        .amount-input {
            width: 100px;
            margin-bottom: 0;
        }
    }

    .form-alert {
        margin: 10px 0;
    }

    .form-container {
        display: grid;
        gap: 10px;
        grid-template-columns: minmax(max-content, 200px) auto;
        height: max-content;
    }

    .age-input {
        margin: 0;
        margin-right: 10px;
        width: 100px;
    }

    .section-title {
        border-bottom: 1px solid var(--clr-black);
        margin: 20px 0;
        font-size: var(--fs-lg);
    }

    .all-col {
        grid-column: 1 / 3;
    }

    .date-input {
        padding: 3px 5px;
        max-width: 240px;
    }

    .submit-area {
        display: flex;
        align-items: center;
        padding-top: 40px;
    }

    .headeless-button {
        padding-top: 20px;
    }

    .referer-res-item {
        display: block;
        position: relative;
        text-align: left;
        width: 100%;
        background: var(--clr-white);
        color: var(--clr-black);
        border-bottom: 1px solid rgba(var(--clr-grey-rgb), 0.2);
        font-size: var(--fs-md);
        padding-right: 15px;

        &.hidden {
            display: none;
        }

        &:hover {
            color: var(--clr-white);
            background: var(--clr-black);
            outline: none;

            &:has(.remover:hover) {
                background-color: #ffd4d4;
                color: var(--clr-black);
            }
        }

        .remover {
            display: block;
            height: 47px;
            width: 40px;
            padding-top: 10px;
            text-align: center;
            position: absolute;
            right: 0;
            top: 50%;
            transform: translateY(-50%);
            cursor: pointer;
            font-size: var(--fs-base);
            color: var(--clr-danger);
        }

        .remover:hover {
            background-color: #ffd4d4;
            border-bottom: 1px solid rgba(var(--clr-grey-rgb), 0.2);
        }
    }
    .patient-tests-selector {
        .tests {
            border-bottom: 1px solid var(--clr-black);
            padding-bottom: 10px;

            > * {
                margin-bottom: 5px;
            }
        }

        .total {
            display: grid;
            grid-template-columns: 1fr 95px;
            padding: 10px 0;
        }
    }
}
</style>
